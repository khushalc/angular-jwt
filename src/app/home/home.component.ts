import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { DatePipe, JsonPipe, UpperCasePipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatIconModule } from '@angular/material/icon';
import { BaseComponent } from '../../core/base/base.component';
import { AuthorizationService } from '../../core/services/authorization.service';
import { AuthService } from '../auth/auth.service';
import { IUser } from '../../core/interfaces/i-user';

/**
 * Landing page after login. Shows the user's identity, role chips, a compact
 * permission summary, and a collapsible view of the raw JWT claims for
 * developer debugging.
 */
@Component({
  selector: 'app-home',
  standalone: true,
  imports: [
    DatePipe,
    JsonPipe,
    UpperCasePipe,
    MatButtonModule,
    MatCardModule,
    MatChipsModule,
    MatDividerModule,
    MatIconModule,
  ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent extends BaseComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly authz = inject(AuthorizationService);

  /** Profile fetched from /auth/me. Null until the request completes. */
  readonly me = signal<IUser | null>(null);
  /** JWT claims — decoded when tokens are stored. Never contains permissions. */
  readonly claims = this.auth.claims;
  /** Role slugs from AuthorizationService (server-fresh via /auth/me). */
  readonly roles = this.authz.roles;
  /** Permission strings — cached in localStorage + refreshed on /auth/me. */
  readonly permissions = this.authz.permissions;
  /** True when the user has the wildcard permission (superadmin). */
  readonly isSuper = this.authz.isSuperAdmin;
  /** Total permission count — displayed as a stat. */
  readonly permissionCount = computed(() => this.permissions().length);

  ngOnInit(): void {
    // Refresh from /auth/me on landing so stats reflect current server state.
    this.auth
      .fetchMe()
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => this.me.set(res.data?.user ?? null),
      });
  }
}
