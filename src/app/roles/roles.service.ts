import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { IBase, IRestResponse } from '../../core/interfaces/i-base';
import { RestService } from '../../core/services/rest.service';

export interface IPermissionRow {
  id: number;
  roleSlug: string;
  itemSlug: string;
  actionSlug: string;
  own: 'yes' | 'no';
  subordinate: 'yes' | 'no';
  other: 'yes' | 'no';
}

export interface IRole extends IBase {
  slug: string;
  roleName: string;
  roleDescription: string | null;
  recordStatus: string;
  permissions?: IPermissionRow[];
}

/**
 * Client for the /roles endpoints. Follows the mas-frontend pattern of
 * extending RestService<T> — CRUD + custom endpoints for the role-scoped
 * permissions collection. Every mutation call goes through the HTTP
 * interceptor so the JWT is attached automatically.
 */
@Injectable({ providedIn: 'root' })
export class RolesService extends RestService<IRole> {
  constructor() {
    super();
    this.setResourceUri('roles');
  }

  listAll(): Observable<IRestResponse<IRole[]>> {
    return this.getAll();
  }

  fetchOne(slug: string): Observable<IRestResponse<IRole>> {
    return this.get<IRole>(slug);
  }

  create(dto: {
    roleName: string;
    roleDescription?: string;
  }): Observable<IRestResponse<IRole>> {
    return this.save(dto);
  }

  updateOne(
    slug: string,
    dto: { roleName?: string; roleDescription?: string },
  ): Observable<IRestResponse<IRole>> {
    return this.patch(slug, dto);
  }

  removeOne(slug: string): Observable<IRestResponse<unknown>> {
    return this.delete(slug);
  }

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
    return this.http.put<IRestResponse<IPermissionRow[]>>(
      this.buildUrl(`${slug}/permissions`),
      { permissions },
    );
  }
}
