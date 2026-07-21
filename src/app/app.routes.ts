import { Routes } from '@angular/router';
import { authGuard, publicOnlyGuard } from '../core/guards/auth.guard';
import { permissionGuard } from '../core/guards/permission.guard';

/**
 * Every guarded route lists every permission its component eventually needs
 * (both for the initial GET and any button action inside it). Keeps the deny
 * decision at the navigation boundary so no 403 API round-trip is required.
 */
export const routes: Routes = [
  {
    path: 'login',
    canActivate: [publicOnlyGuard],
    loadComponent: () =>
      import('./auth/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'register',
    canActivate: [publicOnlyGuard],
    loadComponent: () =>
      import('./auth/register/register.component').then(
        (m) => m.RegisterComponent,
      ),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./layout/layout.component').then((m) => m.LayoutComponent),
    children: [
      {
        path: '',
        loadComponent: () =>
          import('./home/home.component').then((m) => m.HomeComponent),
      },
      {
        path: 'roles',
        canActivate: [permissionGuard],
        data: { permission: 'roles.list' },
        loadComponent: () =>
          import('./roles/roles-list/roles-list.component').then(
            (m) => m.RolesListComponent,
          ),
      },
      {
        path: 'roles/add',
        canActivate: [permissionGuard],
        // add page also writes permissions rows.
        data: { permissions: ['roles.add', 'permissions.edit'] },
        loadComponent: () =>
          import('./roles/role-form/role-form.component').then(
            (m) => m.RoleFormComponent,
          ),
      },
      {
        path: 'roles/:slug/edit',
        canActivate: [permissionGuard],
        // edit page fetches role (view), updates it (edit), and rewrites permissions.
        data: {
          permissions: ['roles.view', 'roles.edit', 'permissions.edit'],
        },
        loadComponent: () =>
          import('./roles/role-form/role-form.component').then(
            (m) => m.RoleFormComponent,
          ),
      },
      {
        path: 'users',
        canActivate: [permissionGuard],
        data: { permission: 'users.list' },
        loadComponent: () =>
          import('./users/users-list/users-list.component').then(
            (m) => m.UsersListComponent,
          ),
      },
      {
        path: 'users/:id/edit',
        canActivate: [permissionGuard],
        // edit page fetches the user first (view), then saves (edit).
        data: { permissions: ['users.view', 'users.edit'] },
        loadComponent: () =>
          import('./users/user-form/user-form.component').then(
            (m) => m.UserFormComponent,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
