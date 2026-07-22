from pydantic import BaseModel, field_validator
from datetime import datetime
from typing import List, Optional


class UserCreate(BaseModel):
    username: str
    password: str

    @field_validator('username')
    @classmethod
    def validate_username(cls, v):
        if len(v) < 3:
            raise ValueError('用户名至少需要3个字符')
        if len(v) > 50:
            raise ValueError('用户名不能超过50个字符')
        return v

    @field_validator('password')
    @classmethod
    def validate_password(cls, v):
        if len(v) < 6:
            raise ValueError('密码至少需要6个字符')
        return v


class UserResponse(BaseModel):
    id: int
    username: str
    created_at: datetime

    class Config:
        from_attributes = True


class UserMemoryUpdate(BaseModel):
    city: Optional[str] = ""
    robot_model: Optional[str] = ""
    home_area: Optional[str] = ""
    floor_material: Optional[str] = ""
    has_pet: Optional[bool] = None
    usage_preference: Optional[str] = ""
    last_issue: Optional[str] = ""
    last_solution: Optional[str] = ""
    extra_notes: Optional[str] = ""


class UserMemoryResponse(UserMemoryUpdate):
    id: int
    user_id: int
    updated_at: datetime

    class Config:
        from_attributes = True


class Token(BaseModel):
    access_token: str
    token_type: str


class ConversationCreate(BaseModel):
    title: Optional[str] = "新对话"


class ConversationResponse(BaseModel):
    id: int
    title: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class MessageCreate(BaseModel):
    content: str


class MessageResponse(BaseModel):
    id: int
    role: str
    content: str
    created_at: datetime

    class Config:
        from_attributes = True


class ConversationDetail(BaseModel):
    id: int
    title: str
    created_at: datetime
    updated_at: datetime
    messages: List[MessageResponse]

    class Config:
        from_attributes = True
