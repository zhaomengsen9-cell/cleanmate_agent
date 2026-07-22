import React, { useState } from 'react';
import { useAuth } from './AuthContext';
import './Login.css';

export const Login: React.FC = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [validationError, setValidationError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login, register } = useAuth();

  const validateInput = () => {
    const normalizedUsername = username.trim();
    if (normalizedUsername.length < 3) {
      setValidationError('用户名至少需要3个字符');
      return false;
    }
    if (normalizedUsername.length > 50) {
      setValidationError('用户名不能超过50个字符');
      return false;
    }
    if (password.length < 6) {
      setValidationError('密码至少需要6个字符');
      return false;
    }
    setValidationError('');
    return true;
  };

  const switchMode = () => {
    setIsLogin(prev => !prev);
    setUsername('');
    setPassword('');
    setError('');
    setSuccessMessage('');
    setValidationError('');
    setIsSubmitting(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    setError('');
    setSuccessMessage('');
    setValidationError('');

    if (!validateInput()) {
      return;
    }

    try {
      setIsSubmitting(true);
      const normalizedUsername = username.trim();
      if (isLogin) {
        await login(normalizedUsername, password);
      } else {
        await register(normalizedUsername, password);
        setIsLogin(true);
        setUsername('');
        setPassword('');
        setSuccessMessage('注册成功，请使用新账号登录');
      }
    } catch (err: any) {
      const errorDetail = err.response?.data?.detail;
      if (!err.response) {
        if (err.code === 'ECONNABORTED') {
          setError('请求超时，请确认后端服务运行正常后再试');
        } else if (err.code === 'ERR_NETWORK') {
          setError('无法连接后端服务，请确认后端已启动并检查地址/CORS配置');
        } else {
          setError(err.message || '请求失败，请稍后重试');
        }
        return;
      }

      if (Array.isArray(errorDetail)) {
        setError(errorDetail.map((e: any) => e.msg).join(', '));
      } else if (typeof errorDetail === 'string') {
        setError(errorDetail);
      } else if (errorDetail && typeof errorDetail === 'object') {
        setError(errorDetail.message || JSON.stringify(errorDetail));
      } else {
        setError('操作失败，请重试');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-box">
        <div className="brand-mark">AI</div>
        <h1>扫地机器人智能客服</h1>
        <p className="login-subtitle">
          {isLogin ? '登录后继续你的专属客服记忆' : '创建账号，保存设备与使用偏好'}
        </p>

        {successMessage && (
          <div className="success-message" role="status">
            {successMessage}
          </div>
        )}

        {(error || validationError) && (
          <div className="error-message" role="alert">
            {validationError || error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>用户名（3-50个字符）</label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              minLength={3}
              maxLength={50}
              disabled={isSubmitting}
              required
            />
          </div>

          <div className="form-group">
            <label>密码（至少6个字符）</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              minLength={6}
              disabled={isSubmitting}
              required
            />
          </div>

          <button type="submit" className="submit-btn" disabled={isSubmitting}>
            {isSubmitting ? (isLogin ? '正在登录...' : '正在注册...') : (isLogin ? '登录' : '注册')}
          </button>
        </form>

        <div className="toggle-mode">
          {isLogin ? '还没有账号？' : '已有账号？'}
          <button type="button" onClick={switchMode} disabled={isSubmitting}>
            {isLogin ? '注册' : '登录'}
          </button>
        </div>
      </div>
    </div>
  );
};
