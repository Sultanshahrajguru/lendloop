// Placeholder generated types — replaced by `npx convex dev` codegen.
// Intentionally loose so the repo typechecks before first Convex setup;
/** eslint-disable @typescript-eslint/no-explicit-any */
interface QueryChain {
  withIndex(name: string, cb: (q: any) => any): QueryChain;
  filter(cb: (q: any) => any): QueryChain;
  order(direction: "asc" | "desc"): QueryChain;
  take(n: number): Promise<any[]>;
  collect(): Promise<any[]>;
  first(): Promise<any>;
  unique(): Promise<any>;
}

export interface QueryCtx {
  db: {
    query(table: string): QueryChain;
    get(id: any): Promise<any>;
    insert(table: string, doc: any): Promise<any>;
    patch(id: any, fields: any): Promise<void>;
    delete(id: any): Promise<void>;
  };
  auth: { getUserIdentity(): Promise<{ subject: string } | null> };
}
export interface MutationCtx extends QueryCtx {
  scheduler: { runAfter(delayMs: number, fn: any, args: any): Promise<any> };
}
export interface ActionCtx {
  auth: { getUserIdentity(): Promise<{ subject: string } | null> };
  runQuery(fn: any, args: any): Promise<any>;
  runMutation(fn: any, args: any): Promise<any>;
  runAction(fn: any, args: any): Promise<any>;
}

type Definition<Ctx> = {
  args?: Record<string, unknown>;
  handler: (ctx: Ctx, args: any) => Promise<any> | any;
};

export declare function query(def: Definition<QueryCtx>): any;
export declare function mutation(def: Definition<MutationCtx>): any;
export declare function action(def: Definition<ActionCtx>): any;
export declare function internalQuery(def: Definition<QueryCtx>): any;
export declare function internalMutation(def: Definition<MutationCtx>): any;
export declare function internalAction(def: Definition<ActionCtx>): any;
export declare function httpAction(
  handler: (ctx: ActionCtx, request: Request) => Promise<Response>,
): any;
