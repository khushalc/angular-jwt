import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { IRole } from '../../roles/roles.service';
import { IManagedUser } from '../users.service';

interface DialogData {
  user: IManagedUser;
  roles: IRole[];
  selected: string[];
}

@Component({
  selector: 'app-assign-roles-dialog',
  standalone: true,
  imports: [FormsModule, MatButtonModule, MatCheckboxModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title>Assign roles</h2>
    <mat-dialog-content>
      <p class="target">
        {{ data.user.firstName }} {{ data.user.lastName }}
        <small>&lt;{{ data.user.email }}&gt;</small>
      </p>
      @for (role of data.roles; track role.slug) {
        <mat-checkbox
          [checked]="selected().includes(role.slug)"
          (change)="toggle(role.slug)"
        >
          <strong>{{ role.roleName }}</strong>
          @if (role.roleDescription) {
            <small class="desc">— {{ role.roleDescription }}</small>
          }
        </mat-checkbox>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="dialogRef.close()">Cancel</button>
      <button
        mat-flat-button
        color="primary"
        [disabled]="selected().length === 0"
        (click)="dialogRef.close(selected())"
      >
        Save
      </button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      mat-checkbox {
        display: block;
        margin: 4px 0;
      }
      .desc {
        opacity: 0.65;
        margin-left: 6px;
        font-weight: 400;
      }
      .target {
        opacity: 0.8;
        margin-bottom: 16px;
      }
    `,
  ],
})
export class AssignRolesDialogComponent {
  protected readonly data = inject<DialogData>(MAT_DIALOG_DATA);
  protected readonly dialogRef = inject(MatDialogRef<AssignRolesDialogComponent>);
  protected readonly selected = signal<string[]>([...this.data.selected]);

  toggle(slug: string): void {
    const current = this.selected();
    this.selected.set(
      current.includes(slug)
        ? current.filter((s) => s !== slug)
        : [...current, slug],
    );
  }
}
