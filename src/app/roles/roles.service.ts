import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { IBase, IRestResponse } from '../../core/interfaces/i-base';
import { RestService } from '../../core/services/rest.service';

/** Single row in the `permissions` table as returned by the backend. */
export interface IPermissionRow {
  id: number;
  roleSlug: string;
  itemSlug: string;
  actionSlug: string;
  own: 'yes' | 'no';
  subordinate: 'yes' | 'no';
  other: 'yes' | 'no';
}

/** Role row returned by /roles. Permissions are embedded when the endpoint eager-loads. */
export interface IRole extends IBase {
  slug: string;
  roleName: string;
  roleDescription: string | null;
  recordStatus: string;
  permissions?: IPermissionRow[];
}

/**
 * Client for the /roles endpoints. Follows the mas-frontend pattern of
 * extending RestService<T> — CRUD + a custom endpoint for the role-scoped
 * permissions collection. Every call goes through inherited helpers so
 * `this.http` never appears here.
 */
@Injectable({ providedIn: 'root' })
export class RolesService extends RestService<IRole> {
  constructor() {
    super();
    this.setResourceUri('roles');
  }

  /** GET /roles — thin domain-named wrapper around getAll(). */
  listAll(): Observable<IRestResponse<IRole[]>> {
    return this.getAll();
  }

  /** GET /roles/:slug — fetches a role and its embedded permission rows. */
  fetchOne(slug: string): Observable<IRestResponse<IRole>> {
    return this.get<IRole>(slug);
  }

  /** POST /roles — creates a role. Slug is server-generated from roleName. */
  create(dto: {
    roleName: string;
    roleDescription?: string;
  }): Observable<IRestResponse<IRole>> {
    return this.save(dto);
  }

  /** PATCH /roles/:slug — updates roleName / roleDescription. */
  updateOne(
    slug: string,
    dto: { roleName?: string; roleDescription?: string },
  ): Observable<IRestResponse<IRole>> {
    return this.patch(slug, dto);
  }

  /** DELETE /roles/:slug — backend blocks removal of built-in roles. */
  removeOne(slug: string): Observable<IRestResponse<unknown>> {
    return this.delete(slug);
  }

  /**
   * PUT /roles/:slug/permissions — replace-all semantics: server deletes
   * the role's existing permission rows and inserts the given set atomically.
   * Nested endpoint expressed as a path suffix on the inherited put().
   */
  upsertPermissions(
    slug: string,
    permissions: {
      itemSlug: string;
      actionSlug: string;
      own?: 'yes' | 'no';
      subordinate?: 'yes' | 'no';
      other?: 'yes' | 'no';
    }[],
  ): Observable<IRestResponse<IPermissionRow[]>> {
    return this.put<IPermissionRow[]>(`${slug}/permissions`, { permissions });
  }
}
