// Placeholder generated types — replaced by `npx convex dev` codegen.
export type TableNames =
  | "users"
  | "tools"
  | "borrowRequests"
  | "automationEvents";

export type Id<TableName extends TableNames> = string & {
  readonly __tableName: TableName;
};

interface BaseDoc<TableName extends TableNames> {
  _id: Id<TableName>;
  _creationTime: number;
}

export interface UserDoc extends BaseDoc<"users"> {
  clerkId: string;
  role: "admin" | "user";
  trustedLender: boolean;
  createdAt: number;
}

export interface ToolDoc extends BaseDoc<"tools"> {
  ownerId: Id<"users">;
  name: string;
  category: string;
  condition: string;
  description: string;
  available: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface BorrowRequestDoc extends BaseDoc<"borrowRequests"> {
  toolId: Id<"tools">;
  borrowerId: Id<"users">;
  ownerId: Id<"users">;
  startDate: string;
  endDate: string;
  status: "pending" | "approved" | "declined" | "returned" | "cancelled";
  reminderSentAt?: number;
  lastAutomationActivity?: string;
  createdAt: number;
  updatedAt: number;
}

export interface AutomationEventDoc extends BaseDoc<"automationEvents"> {
  idempotencyKey: string;
  type: string;
  requestId?: Id<"borrowRequests">;
  detail: string;
  createdAt: number;
}

export type Doc<TableName extends TableNames> = {
  users: UserDoc;
  tools: ToolDoc;
  borrowRequests: BorrowRequestDoc;
  automationEvents: AutomationEventDoc;
}[TableName];
