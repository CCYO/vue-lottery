/**
 * 定義標準化 API 回應介面。
 * T 是業務數據的類型。
 */
export interface StandardApiResponse<T = any> {
  data: T | null;
  errno: number; // 業務錯誤碼，0 通常表示成功
  message: string;
}

/**
 * 对应后端的 ErrModel 结构，用于接收错误响应体。
 */
export interface StandardErrorResponse {
  /** 业务错误码 */
  errno: number;
  /** 错误消息 */
  message?: string;
  /** 强制前端退出登录的标记。只有在 true 时存在。 */
  forceLogout?: boolean;

  // 如果 _Model 中还有其他属性，也应该包含进来。
  [key: string]: any; // 允许有其他未定义的属性（如 data）
}

/**
 * 用於 getProfile 的數據結構。
 */
export interface UserProfile {
  user_id: string | undefined;
  email: string | null | undefined;
  nickname: string | undefined;
  avatar: string | undefined;
}

export interface EnhancedError extends StandardErrorResponse {
  status?: number; // HTTP 狀態碼
  _isAxiosError: true;
}
