import { Routes } from '@angular/router';
import { authGuard, publicOnlyGuard } from '../core/guards/auth.guard';
import { permissionGuard } from '../core/guards/permission.guard';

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
        data: { permission: 'roles.add' },
        loadComponent: () =>
          import('./roles/role-form/role-form.component').then(
            (m) => m.RoleFormComponent,
          ),
      },
      {
        path: 'roles/:slug/edit',
        canActivate: [permissionGuard],
        data: { permission: 'roles.edit' },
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
        data: { permission: 'users.edit' },
        loadComponent: () =>
          import('./users/user-form/user-form.component').then(
            (m) => m.UserFormComponent,
          ),
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
