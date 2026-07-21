import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { IBase, IRestResponse } from '../../core/interfaces/i-base';
import { IUser } from '../../core/interfaces/i-user';
import { RestService } from '../../core/services/rest.service';

export interface IManagedUser extends IUser, IBase {}

export interface IListUsersParams {
  pageNumber?: number;
  pageSize?: number;
  sortField?: string;
  sortDirection?: 'ASC' | 'DESC';
  search?: string;
}

/**
 * Client for /users. Wraps the RestService<T> CRUD helpers plus two
 * nested endpoints: role listing and role assignment (which live under
 * /users/:id/roles on the backend). listAll() forwards pagination/sort/search
 * params through to the interceptor so callers just pass an options bag.
 */
@Injectable({ providedIn: 'root' })
export class UsersService extends RestService<IManagedUser> {
  constructor() {
    super();
    this.setResourceUri('users');
  }

  listAll(
    params: IListUsersParams = {},
  ): Observable<IRestResponse<IManagedUser[]>> {
    const query: Record<string, string | number> = {};
    if (params.pageNumber !== undefined) query['pageNumber'] = params.pageNumber;
    if (params.pageSize !== undefined) query['pageSize'] = params.pageSize;
    if (params.sortField) query['sortField'] = params.sortField;
    if (params.sortDirection) query['sortDirection'] = params.sortDirection;
    if (params.search) query['search'] = params.search;
    return this.get<IManagedUser[]>('', query);
  }

  fetchOne(id: number): Observable<IRestResponse<IManagedUser>> {
    return this.getById(id);
  }

  update(
    id: number,
    dto: Partial<IManagedUser>,
  ): Observable<IRestResponse<IManagedUser>> {
    return this.patch(id, dto);
  }

  removeOne(id: number): Observable<IRestResponse<unknown>> {
    return this.delete(id);
  }

  listRoles(userId: number): Observable<IRestResponse<string[]>> {
    return this.http.get<IRestResponse<string[]>>(
      this.buildUrl(`${userId}/roles`),
    );
  }

  assignRoles(
    userId: number,
    roleSlugs: string[],
  ): Observable<IRestResponse<string[]>> {
    return this.http.put<IRestResponse<string[]>>(
      this.buildUrl(`${userId}/roles`),
      { roleSlugs },
    );
  }
}
