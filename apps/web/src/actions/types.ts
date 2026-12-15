export type ActionState = {
  ok?: boolean;
  error?: string | null;
  fieldErrors?: Record<string, string>;
  message?: string | null;
};

export const initialActionState: ActionState = {};
