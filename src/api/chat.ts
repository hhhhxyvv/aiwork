import request from "@/utils/request";
export interface Conversation {
  id: number;
  applicationId: number;
  studentUserId: number;
  hrUserId: number;
  jobId: number;
  resumeId: number;
  studentReadId: number;
  hrReadId: number;
}
export interface Message {
  id: number;
  conversationId: number;
  senderId: number;
  clientMessageId: string;
  content: string;
  type: "TEXT" | "AUTO_REPLY";
  createdAt: string;
}
export interface ChatItem {
  conversation: Conversation;
  unread: number;
  job: {
    id: number;
    jobTitle: string;
    city: string;
    requirements: string;
    minSalary: number;
    maxSalary: number;
  };
  peerName: string;
  peerOnline: boolean;
  lastMessage: Message | null;
}
export interface Application {
  applicationId: number;
  jobId: number;
  jobTitle: string;
  publisherRole: string;
  status: number;
}
export interface Setting {
  enabled: boolean;
  content: string;
}
export const listChats = () =>
  request.get("/chat/conversations") as unknown as Promise<ChatItem[]>;
export const openChat = (applicationId: number) =>
  request.post("/chat/conversations/open", {
    applicationId,
  }) as unknown as Promise<Conversation>;
export const listApplications = (silentBusinessError = false) =>
  request.get<unknown, Application[]>("/chat/applications", { silentBusinessError });
export const listMessages = (
  id: number,
  params: { afterId?: number; beforeId?: number; limit?: number } = {},
) =>
  request.get(`/chat/conversations/${id}/messages`, {
    params,
  }) as unknown as Promise<Message[]>;
export const sendMessage = (
  id: number,
  clientMessageId: string,
  content: string,
) =>

//前端发送http
  request.post(`/chat/conversations/${id}/messages`, {
    clientMessageId,
    content,
  }) as unknown as Promise<{ clientMessageId: string; status: "ACCEPTED" }>;
export const markRead = (id: number, messageId: number) =>
  request.put(`/chat/conversations/${id}/read`, { messageId });
export const getMessageReceipts = (id: number, clientMessageIds: string[]) =>
  request.post(`/chat/conversations/${id}/receipts`, {
    clientMessageIds,
  }) as unknown as Promise<Message[]>;
export const getSetting = () =>
  request.get("/chat/settings") as unknown as Promise<Setting>;
export const saveSetting = (setting: Setting) =>
  request.put("/chat/settings", setting);
export const getChatResume = (id: number) =>
  request.get(`/chat/conversations/${id}/resume`) as unknown as Promise<{
    title: string;
    content: string;
    attachmentName: string | null;
  }>;
export const downloadChatResume = (id: number) =>
  request.get<unknown, Blob>(`/chat/conversations/${id}/resume/file`, {
    responseType: "blob",
  });
  //向后端申请一次性票据
export const getChatTicket = () =>
  request.post("/chat/ticket") as unknown as Promise<{ ticket: string }>;
