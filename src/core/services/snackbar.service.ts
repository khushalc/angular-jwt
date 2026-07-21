import { inject, Injectable } from '@angular/core';
import { MatSnackBar, MatSnackBarConfig } from '@angular/material/snack-bar';

/**
 * App-wide notification helper. Centralising the MatSnackBar config here
 * keeps success / error / info toasts visually consistent — components
 * shouldn't touch MatSnackBar directly.
 */
@Injectable({ providedIn: 'root' })
export class SnackbarService {
  private readonly snackBar = inject(MatSnackBar);

  private readonly baseConfig: MatSnackBarConfig = {
    duration: 3500,
    horizontalPosition: 'right',
    verticalPosition: 'top',
  };

  success(message: string): void {
    this.snackBar.open(message, 'OK', {
      ...this.baseConfig,
      panelClass: ['snackbar-success'],
    });
  }

  error(message: string): void {
    this.snackBar.open(message, 'Dismiss', {
      ...this.baseConfig,
      duration: 5000,
      panelClass: ['snackbar-error'],
    });
  }

  info(message: string): void {
    this.snackBar.open(message, 'OK', {
      ...this.baseConfig,
      panelClass: ['snackbar-info'],
    });
  }
}
