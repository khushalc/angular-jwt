import { NgTemplateOutlet } from '@angular/common';
import { Component, input, TemplateRef, contentChild } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * Shared empty-state block. Centred icon + title + subtitle + optional action
 * area. Used by list pages when they have zero rows so the screen isn't just
 * a blank card.
 *
 * Usage:
 *   <app-empty-state
 *     icon="group_add"
 *     title="No users yet"
 *     subtitle="Register a user to see them here."
 *   >
 *     <ng-template>
 *       <button mat-flat-button color="primary">Register user</button>
 *     </ng-template>
 *   </app-empty-state>
 */
@Component({
  selector: 'app-empty-state',
  standalone: true,
  imports: [NgTemplateOutlet, MatIconModule],
  template: `
    <div class="empty-state">
      <mat-icon class="empty-icon">{{ icon() }}</mat-icon>
      <h3 class="empty-title">{{ title() }}</h3>
      @if (subtitle()) {
        <p class="empty-subtitle">{{ subtitle() }}</p>
      }
      @if (actionTpl()) {
        <div class="empty-action">
          <ng-container [ngTemplateOutlet]="actionTpl()!" />
        </div>
      }
    </div>
  `,
  styles: [
    `
      .empty-state {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 48px 24px;
        text-align: center;
        color: var(--mat-sys-on-surface-variant);
      }
      .empty-icon {
        font-size: 56px;
        width: 56px;
        height: 56px;
        opacity: 0.5;
        margin-bottom: 12px;
      }
      .empty-title {
        margin: 0 0 4px;
        color: var(--mat-sys-on-surface);
        font-weight: 500;
      }
      .empty-subtitle {
        margin: 0;
        max-width: 380px;
        opacity: 0.8;
      }
      .empty-action {
        margin-top: 20px;
      }
    `,
  ],
})
export class EmptyStateComponent {
  /** Material icon name for the illustration. */
  readonly icon = input.required<string>();
  /** Short bold title above the subtitle. */
  readonly title = input.required<string>();
  /** Optional secondary line under the title. */
  readonly subtitle = input<string | undefined>(undefined);
  /**
   * Optional CTA template (e.g. a button). Projected via ng-template so
   * consumers keep control over the action markup + click handlers.
   */
  readonly actionTpl = contentChild(TemplateRef<unknown>);
}
