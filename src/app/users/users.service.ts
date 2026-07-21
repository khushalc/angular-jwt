import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { IBase, IRestResponse } from '../../core/interfaces/i-base';
import { IUser } from '../../core/interfaces/i-user';
import {
  IPaginationParams,
  RestService,
} from '../../core/services/rest.service';

/** Row shape used by the admin surface — the raw user with audit fields. */
export interface IManagedUser extends IUser, IBase {}

/**
 * Optional filter shape for listAll(). Currently just the shared
 * IPaginationParams — kept as its own alias so future user-specific filters
 * (e.g. status, role) can extend it without breaking callers.
 */
export type IListUsersParams = IPaginationParams;

/**
 * Client for /users. Wraps the RestService<T> CRUD helpers plus two
 * nested endpoints: role listing and role assignment (which live under
 * /users/:id/roles on the backend). ALL calls delegate to inherited methods
 * — child services never touch `this.http` directly, so the base can add
 * cross-cutting behaviour (metrics, retries) in one place.
 */
@Injectable({ providedIn: 'root' })
export class UsersService extends RestService<IManagedUser> {
  constructor() {
    super();
    this.setResourceUri('users');
  }

  /**
   * Paginated user fetch. Thin adapter over the inherited listPaginated —
   * exists so callers use a domain-named method (`listAll`) instead of the
   * generic base name.
   */
  listAll(
    params: IListUsersParams = {},
  ): Observable<IRestResponse<IManagedUser[]>> {
    return this.listPaginated(params);
  }

  /** GET a single user by id. */
  fetchOne(id: number): Observable<IRestResponse<IManagedUser>> {
    return this.getById(id);
  }

  /** PATCH a user's mutable fields. */
  update(
    id: number,
    dto: Partial<IManagedUser>,
  ): Observable<IRestResponse<IManagedUser>> {
    return this.patch(id, dto);
  }

  /** DELETE a user. */
  removeOne(id: number): Observable<IRestResponse<unknown>> {
    return this.delete(id);
  }

  /**
   * GET /users/:id/roles — returns the array of role slugs currently
   * assigned to the user. Nested endpoint expressed as a path suffix on the
   * inherited get().
   */
  listRoles(userId: number): Observable<IRestResponse<string[]>> {
    return this.get<string[]>(`${userId}/roles`);
  }

  /**
   * PUT /users/:id/roles with the desired role set — server replaces the
   * user's assignments in a single transaction.
   */
  assignRoles(
    userId: number,
    roleSlugs: string[],
  ): Observable<IRestResponse<string[]>> {
    return this.put<string[]>(`${userId}/roles`, { roleSlugs });
  }
}
