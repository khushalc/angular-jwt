export interface IBase {
  id: number;
  createdOn?: string | Date;
  modifiedOn?: string | Date;
  createdByUserId?: string | null;
  modifiedByUserId?: string | null;
}

export interface IRestResponse<T = unknown> {
  status: boolean;
  code: number;
  data?: T;
  count?: number;
  message?: string;
  errors?: unknown;
}
