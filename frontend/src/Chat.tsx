import React, { useState, useEffect, useRef } from 'react';
import { conversationAPI, memoryAPI, API_BASE_URL } from './api';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useAuth } from './AuthContext';
import './Chat.css';

// 临时在这里定义类型
type Conversation = {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
};

type Message = {
  id: number;
  role: string;
  content: string;
  created_at: string;
};

type MemoryState = {
  city: string;
  robot_model: string;
  home_area: string;
  floor_material: string;
  has_pet: boolean | null;
  usage_preference: string;
  last_issue: string;
  last_solution: string;
  extra_notes: string;
};

const emptyMemory: MemoryState = {
  city: '',
  robot_model: '',
  home_area: '',
  floor_material: '',
  has_pet: null,
  usage_preference: '',
  last_issue: '',
  last_solution: '',
  extra_notes: '',
};

export const Chat: React.FC = () => {
  const { user, logout } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [currentConversation, setCurrentConversation] = useState<number | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [memory, setMemory] = useState<MemoryState>(emptyMemory);
  const [memoryStatus, setMemoryStatus] = useState('');
  const [savingMemory, setSavingMemory] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadConversations();
    loadMemory();
  }, []);

  useEffect(() => {
    if (currentConversation) {
      loadMessages(currentConversation);
    }
  }, [currentConversation]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const loadConversations = async () => {
    try {
      const data = await conversationAPI.list();
      setConversations(data);
    } catch (error) {
      console.error('加载对话列表失败:', error);
    }
  };

  const loadMemory = async () => {
    try {
      const data = await memoryAPI.get();
      setMemory({
        city: data.city || '',
        robot_model: data.robot_model || '',
        home_area: data.home_area || '',
        floor_material: data.floor_material || '',
        has_pet: data.has_pet,
        usage_preference: data.usage_preference || '',
        last_issue: data.last_issue || '',
        last_solution: data.last_solution || '',
        extra_notes: data.extra_notes || '',
      });
    } catch (error) {
      console.error('加载长期记忆失败:', error);
    }
  };

  const saveMemory = async () => {
    try {
      setSavingMemory(true);
      setMemoryStatus('');
      await memoryAPI.update(memory);
      setMemoryStatus('已保存');
    } catch (error) {
      console.error('保存长期记忆失败:', error);
      setMemoryStatus('保存失败');
    } finally {
      setSavingMemory(false);
    }
  };

  const loadMessages = async (conversationId: number) => {
    try {
      const data = await conversationAPI.get(conversationId);
      setMessages(data.messages);
    } catch (error) {
      console.error('加载消息失败:', error);
    }
  };

  const createNewConversation = async () => {
    try {
      const newConv = await conversationAPI.create('新对话');
      setConversations([newConv, ...conversations]);
      setCurrentConversation(newConv.id);
      setMessages([]);
    } catch (error) {
      console.error('创建对话失败:', error);
    }
  };

  const deleteConversation = async (id: number) => {
    try {
      await conversationAPI.delete(id);
      setConversations(conversations.filter(c => c.id !== id));
      if (currentConversation === id) {
        setCurrentConversation(null);
        setMessages([]);
      }
    } catch (error) {
      console.error('删除对话失败:', error);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || !currentConversation || isLoading) return;

    const text = input.trim();
    const userMessageId = Date.now();
    const assistantMessageId = userMessageId + 1;
    const userMessage: Message = {
      id: userMessageId,
      role: 'user',
      content: text,
      created_at: new Date().toISOString(),
    };
    const thinkingMessage: Message = {
      id: assistantMessageId,
      role: 'assistant',
      content: '正在思考中🤔',
      created_at: new Date().toISOString(),
    };

    setMessages(prev => [...prev, userMessage, thinkingMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await fetch(
        `${API_BASE_URL}/conversations/${currentConversation}/messages`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${localStorage.getItem('token')}`,
          },
          body: JSON.stringify({ content: text }),
        }
      );

      if (!response.ok) {
        let errorMessage = `发送失败（${response.status}）`;
        try {
          const payload = await response.json();
          const detail = payload?.detail;
          if (typeof detail === 'string') {
            errorMessage = detail;
          }
        } catch {
          // ignore json parse error
        }
        throw new Error(errorMessage);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let pendingText = '';
      const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
      const appendAssistantText = (piece: string) => {
        if (!piece) return;
        setMessages(prev =>
          prev.map(msg =>
            msg.id === assistantMessageId
              ? {
                  ...msg,
                  content: msg.content === '正在思考中🤔' ? piece : `${msg.content}${piece}`,
                }
              : msg
          )
        );
      };
      const flushPendingText = async () => {
        while (pendingText.length > 0) {
          const piece = pendingText.slice(0, 2);
          pendingText = pendingText.slice(2);
          appendAssistantText(piece);
          await sleep(22);
        }
      };

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          pendingText += decoder.decode(value, { stream: true });
          await flushPendingText();
        }
        pendingText += decoder.decode();
        await flushPendingText();
      }

      await loadConversations();
    } catch (error) {
      console.error('发送消息失败:', error);
      setMessages(prev =>
        prev.map(msg =>
          msg.id === assistantMessageId
            ? {
                ...msg,
                content: error instanceof Error ? error.message : '发送消息失败，请重试',
              }
            : msg
        )
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="chat-container">
      <div className="sidebar">
        <div className="sidebar-header">
          <h2>对话历史</h2>
          <button onClick={createNewConversation} className="new-chat-btn">
            + 新对话
          </button>
        </div>

        <div className="memory-panel">
          <div className="memory-panel-header">
            <h3>长期记忆</h3>
            <button className="memory-save-btn" onClick={saveMemory} disabled={savingMemory}>
              {savingMemory ? '保存中...' : '保存'}
            </button>
          </div>

          <div className="memory-grid">
            <label className="memory-field">
              <span>城市</span>
              <input
                type="text"
                value={memory.city}
                onChange={(e) => setMemory(prev => ({ ...prev, city: e.target.value }))}
                placeholder="例如：深圳"
              />
            </label>

            <label className="memory-field">
              <span>机器人型号</span>
              <input
                type="text"
                value={memory.robot_model}
                onChange={(e) => setMemory(prev => ({ ...prev, robot_model: e.target.value }))}
                placeholder="例如：X20 Pro"
              />
            </label>

            <label className="memory-field">
              <span>住房面积</span>
              <input
                type="text"
                value={memory.home_area}
                onChange={(e) => setMemory(prev => ({ ...prev, home_area: e.target.value }))}
                placeholder="例如：90㎡"
              />
            </label>

            <label className="memory-field">
              <span>地面材质</span>
              <input
                type="text"
                value={memory.floor_material}
                onChange={(e) => setMemory(prev => ({ ...prev, floor_material: e.target.value }))}
                placeholder="例如：木地板+瓷砖"
              />
            </label>

            <label className="memory-field checkbox-field">
              <span>有宠物</span>
              <input
                type="checkbox"
                checked={memory.has_pet === true}
                onChange={(e) => setMemory(prev => ({ ...prev, has_pet: e.target.checked }))}
              />
            </label>

            <label className="memory-field">
              <span>使用偏好</span>
              <textarea
                value={memory.usage_preference}
                onChange={(e) => setMemory(prev => ({ ...prev, usage_preference: e.target.value }))}
                placeholder="例如：更重视静音和拖地效果"
                rows={2}
              />
            </label>

            <label className="memory-field">
              <span>最近问题</span>
              <textarea
                value={memory.last_issue}
                onChange={(e) => setMemory(prev => ({ ...prev, last_issue: e.target.value }))}
                placeholder="例如：APP 断连、吸力变弱"
                rows={2}
              />
            </label>

            <label className="memory-field">
              <span>最近方案</span>
              <textarea
                value={memory.last_solution}
                onChange={(e) => setMemory(prev => ({ ...prev, last_solution: e.target.value }))}
                placeholder="例如：重置路由器并重新配网"
                rows={2}
              />
            </label>

            <label className="memory-field">
              <span>备注</span>
              <textarea
                value={memory.extra_notes}
                onChange={(e) => setMemory(prev => ({ ...prev, extra_notes: e.target.value }))}
                placeholder="例如：家里有长毛地毯"
                rows={2}
              />
            </label>
          </div>

          {memoryStatus && <div className="memory-status">{memoryStatus}</div>}
        </div>

        <div className="conversations-list">
          {conversations.map(conv => (
            <div
              key={conv.id}
              className={`conversation-item ${currentConversation === conv.id ? 'active' : ''}`}
              onClick={() => setCurrentConversation(conv.id)}
            >
              <div className="conversation-title">{conv.title}</div>
              <button
                className="delete-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  deleteConversation(conv.id);
                }}
              >
                ×
              </button>
            </div>
          ))}
        </div>

        <div className="sidebar-footer">
          <div className="user-info">
            <span>{user?.username}</span>
            <button onClick={logout} className="logout-btn">退出</button>
          </div>
        </div>
      </div>

      <div className="chat-main">
        {currentConversation ? (
          <>
            <div className="messages-container">
              {messages.map((msg) => (
                <div key={msg.id} className={`message ${msg.role}`}>
                  <div className={`message-avatar ${msg.role}`}>
                    {msg.role === 'user' ? (user?.username?.slice(0, 1).toUpperCase() || 'U') : '🤖'}
                  </div>
                  <div className="message-content">
                    {msg.role === 'assistant' ? (
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.content}</ReactMarkdown>
                    ) : (
                      msg.content
                    )}
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <div className="input-container">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && sendMessage()}
                placeholder="输入您的问题..."
                disabled={isLoading}
              />
              <button onClick={sendMessage} disabled={isLoading || !input.trim()}>
                {isLoading ? '发送中...' : '发送'}
              </button>
            </div>
          </>
        ) : (
          <div className="empty-state">
            <h2>欢迎使用扫地机器人智能客服</h2>
            <p>请选择或创建一个对话开始聊天</p>
          </div>
        )}
      </div>
    </div>
  );
};
