import { Component, inject, OnInit, signal } from '@angular/core';
import { DatePipe, JsonPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { BaseComponent } from '../../core/base/base.component';
import { AuthService } from '../auth/auth.service';
import { IUser } from '../../core/interfaces/i-user';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [DatePipe, JsonPipe, MatCardModule],
  templateUrl: './home.component.html',
  styleUrl: './home.component.scss',
})
export class HomeComponent extends BaseComponent implements OnInit {
  private readonly auth = inject(AuthService);

  readonly me = signal<IUser | null>(null);
  readonly claims = this.auth.claims;

  ngOnInit(): void {
    this.auth
      .fetchMe()
      .pipe(this.untilDestroyed())
      .subscribe({
        next: (res) => this.me.set(res.data?.user ?? null),
      });
  }
}
