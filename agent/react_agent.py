from langchain.agents import create_agent
from model.factory import chat_model
from utils.prompt_loader import load_system_prompts
from agent.tools.agent_tools import (rag_summarize, get_weather, get_user_location, get_user_id,
                                     get_current_month, fetch_external_data, fill_context_for_report)
from agent.tools.middleware import monitor_tool, log_before_model, report_prompt_switch
from typing import Mapping, Sequence


class ReactAgent:
    def __init__(self):
        self.agent = create_agent(
            model=chat_model,
            system_prompt=load_system_prompts(),
            tools=[rag_summarize, get_weather, get_user_location, get_user_id,
                   get_current_month, fetch_external_data, fill_context_for_report],
            middleware=[monitor_tool, log_before_model, report_prompt_switch],
        )

    def execute_stream(
            self,
            query: str,
            history: Sequence[Mapping[str, str]] | None = None,
            memory_context: str | None = None,
    ):
        def normalize_history(messages: Sequence[Mapping[str, str]] | None, limit: int = 10) -> list[dict[str, str]]:
            normalized = []
            for message in list(messages or [])[-limit:]:
                role = message.get("role")
                content = str(message.get("content") or "").strip()
                if role not in {"user", "assistant"} or not content:
                    continue
                normalized.append({"role": role, "content": content})
            return normalized

        def strip_query_echo(text: str, user_query: str) -> str:
            query_text = user_query.strip()
            cleaned = text.strip()
            if not cleaned or not query_text:
                return cleaned

            # 处理常见的前缀回显场景：问题：xxx / 用户问题：xxx / 直接复述 xxx
            prefixes = [
                query_text,
                f"问题：{query_text}",
                f"问题:{query_text}",
                f"用户问题：{query_text}",
                f"用户问题:{query_text}",
            ]
            changed = True
            while changed:
                changed = False
                for prefix in prefixes:
                    if cleaned.startswith(prefix):
                        cleaned = cleaned[len(prefix):].lstrip(" \n：:，,。")
                        changed = True

            lines = cleaned.splitlines()
            while lines and lines[0].strip().strip("\"“”") == query_text:
                lines.pop(0)
            return "\n".join(lines).strip()

        def to_text(content) -> str:
            if isinstance(content, str):
                return content
            if isinstance(content, list):
                text_parts = []
                for item in content:
                    if isinstance(item, dict) and item.get("type") == "text":
                        text_parts.append(item.get("text", ""))
                return "".join(text_parts)
            return str(content or "")

        messages = []
        if memory_context and memory_context.strip():
            messages.append({"role": "system", "content": memory_context.strip()})
        messages.extend(normalize_history(history))
        messages.append({"role": "user", "content": query})

        input_dict = {
            "messages": messages
        }

        # 直接获取最终状态，避免将中间思考过程传给前端
        result = self.agent.invoke(input_dict, context={"report": False})
        messages = result.get("messages", [])
        final_output = ""
        for msg in reversed(messages):
            if getattr(msg, "type", None) != "ai":
                continue
            output = strip_query_echo(to_text(msg.content), query)
            if output:
                final_output = output
                break

        if not final_output:
            return

        # 最终答案按每次两个字符流式输出
        for i in range(0, len(final_output), 2):
            yield final_output[i:i + 2]


if __name__ == '__main__':
    agent = ReactAgent()

    for chunk in agent.execute_stream("给我生成我的使用报告"):
        print(chunk, end="", flush=True)
