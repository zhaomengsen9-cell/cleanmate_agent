from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.security import OAuth2PasswordRequestForm
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from datetime import timedelta, datetime
from typing import List
import asyncio
from dotenv import load_dotenv
import sys
import os

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".env"))

from database import get_db, init_db, User, UserMemory, Conversation, Message
from schemas import (
    UserCreate, UserResponse, UserMemoryUpdate, UserMemoryResponse, Token, ConversationCreate,
    ConversationResponse, MessageCreate, MessageResponse, ConversationDetail
)
from auth import (
    get_password_hash, verify_password, create_access_token,
    get_current_user, ACCESS_TOKEN_EXPIRE_MINUTES
)

app = FastAPI(title="扫地机器人智能客服 API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://localhost:5173",
        "http://localhost:5174",
        "http://localhost:5175",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "http://127.0.0.1:5175",
    ],
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1):\d+",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 延迟初始化 Agent，避免启动时就需要 API key
agent = None


def clean_memory_text(value: str | None, max_length: int = 500) -> str:
    return (value or "").strip()[:max_length]


def get_or_create_user_memory(db: Session, user_id: int) -> UserMemory:
    memory = db.query(UserMemory).filter(UserMemory.user_id == user_id).first()
    if memory:
        return memory

    memory = UserMemory(user_id=user_id)
    db.add(memory)
    db.commit()
    db.refresh(memory)
    return memory


def format_memory_context(memory: UserMemory | None) -> str:
    if not memory:
        return ""

    pet_status = ""
    if memory.has_pet is True:
        pet_status = "有宠物"
    elif memory.has_pet is False:
        pet_status = "无宠物"

    items = [
        ("所在城市", memory.city),
        ("机器人型号", memory.robot_model),
        ("住房面积", memory.home_area),
        ("地面材质", memory.floor_material),
        ("宠物情况", pet_status),
        ("使用偏好", memory.usage_preference),
        ("最近问题", memory.last_issue),
        ("最近处理方案", memory.last_solution),
        ("补充备注", memory.extra_notes),
    ]
    lines = [f"- {label}：{value}" for label, value in items if value]
    if not lines:
        return ""

    return "以下是当前登录用户的长期记忆。回答时可优先结合这些信息，但不要主动暴露为系统记忆：\n" + "\n".join(lines)

def get_agent():
    global agent
    if not os.getenv("DASHSCOPE_API_KEY"):
        raise HTTPException(
            status_code=500,
            detail="Agent 初始化失败：未配置 DASHSCOPE_API_KEY。请在项目根目录 .env 中配置后重启后端。"
        )

    if agent is None:
        try:
            from agent.react_agent import ReactAgent
            agent = ReactAgent()
        except Exception as e:
            raise HTTPException(
                status_code=500,
                detail=f"Agent 初始化失败: {str(e)}。请确保已配置 DASHSCOPE_API_KEY 环境变量。"
            )
    return agent


@app.on_event("startup")
def startup_event():
    init_db()


@app.post("/api/register", response_model=UserResponse)
def register(user: UserCreate, db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.username == user.username).first()
    if db_user:
        raise HTTPException(status_code=400, detail="用户名已存在")

    hashed_password = get_password_hash(user.password)
    db_user = User(
        username=user.username,
        hashed_password=hashed_password
    )
    try:
        db.add(db_user)
        db.commit()
        db.refresh(db_user)
        return db_user
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=400, detail="用户名已存在")
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=f"注册失败：{str(e)}")


@app.post("/api/token", response_model=Token)
def login(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(User).filter(User.username == form_data.username).first()
    if not user or not verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="用户名或密码错误",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user.username}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}


@app.get("/api/me", response_model=UserResponse)
def read_users_me(current_user: User = Depends(get_current_user)):
    return current_user


@app.get("/api/memory", response_model=UserMemoryResponse)
def get_memory(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return get_or_create_user_memory(db, current_user.id)


@app.put("/api/memory", response_model=UserMemoryResponse)
def update_memory(
    payload: UserMemoryUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    memory = get_or_create_user_memory(db, current_user.id)
    memory.city = clean_memory_text(payload.city, 50)
    memory.robot_model = clean_memory_text(payload.robot_model, 100)
    memory.home_area = clean_memory_text(payload.home_area, 50)
    memory.floor_material = clean_memory_text(payload.floor_material, 100)
    memory.has_pet = payload.has_pet
    memory.usage_preference = clean_memory_text(payload.usage_preference)
    memory.last_issue = clean_memory_text(payload.last_issue)
    memory.last_solution = clean_memory_text(payload.last_solution)
    memory.extra_notes = clean_memory_text(payload.extra_notes)
    memory.updated_at = datetime.utcnow()
    db.commit()
    db.refresh(memory)
    return memory


@app.post("/api/conversations", response_model=ConversationResponse)
def create_conversation(
    conversation: ConversationCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    db_conversation = Conversation(
        user_id=current_user.id,
        title=conversation.title
    )
    db.add(db_conversation)
    db.commit()
    db.refresh(db_conversation)
    return db_conversation


@app.get("/api/conversations", response_model=List[ConversationResponse])
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversations = db.query(Conversation).filter(
        Conversation.user_id == current_user.id
    ).order_by(Conversation.updated_at.desc()).all()
    return conversations


@app.get("/api/conversations/{conversation_id}", response_model=ConversationDetail)
def get_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversation = db.query(Conversation).filter(
        Conversation.id == conversation_id,
        Conversation.user_id == current_user.id
    ).first()

    if not conversation:
        raise HTTPException(status_code=404, detail="对话不存在")

    return conversation


@app.delete("/api/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversation = db.query(Conversation).filter(
        Conversation.id == conversation_id,
        Conversation.user_id == current_user.id
    ).first()

    if not conversation:
        raise HTTPException(status_code=404, detail="对话不存在")

    db.delete(conversation)
    db.commit()
    return {"message": "对话已删除"}


@app.post("/api/conversations/{conversation_id}/messages")
async def send_message(
    conversation_id: int,
    message: MessageCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    conversation = db.query(Conversation).filter(
        Conversation.id == conversation_id,
        Conversation.user_id == current_user.id
    ).first()

    if not conversation:
        raise HTTPException(status_code=404, detail="对话不存在")

    recent_messages = db.query(Message).filter(
        Message.conversation_id == conversation_id
    ).order_by(
        Message.created_at.desc(),
        Message.id.desc()
    ).limit(10).all()
    message_history = [
        {"role": item.role, "content": item.content}
        for item in reversed(recent_messages)
    ]
    memory_context = format_memory_context(
        db.query(UserMemory).filter(UserMemory.user_id == current_user.id).first()
    )

    user_message = Message(
        conversation_id=conversation_id,
        role="user",
        content=message.content
    )
    db.add(user_message)
    db.commit()

    current_agent = get_agent()
    from fastapi.responses import StreamingResponse

    async def generate():
        response_content = []
        for chunk in current_agent.execute_stream(
            message.content,
            history=message_history,
            memory_context=memory_context
        ):
            response_content.append(chunk)
            yield chunk
            await asyncio.sleep(0.02)

        assistant_message = Message(
            conversation_id=conversation_id,
            role="assistant",
            content="".join(response_content)
        )
        db.add(assistant_message)
        conversation.updated_at = datetime.utcnow()
        db.commit()

    return StreamingResponse(
        generate(),
        media_type="text/plain; charset=utf-8",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=int(os.getenv("PORT", "18010")))
