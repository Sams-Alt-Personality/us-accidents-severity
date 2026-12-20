import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService, errorText } from './api.service';

@Component({
  selector: 'app-account',
  imports: [FormsModule],
  styleUrl: './panels.css',
  template: `
    @if (api.user(); as user) {
      <div class="bar">
        <span>Logged in as <strong>{{user.name}}</strong></span>
        <button type="button" class="btn" (click)="api.logout()">Log out</button>
      </div>
    } @else {
      <form class="panel" (ngSubmit)="submit()" aria-label="Account">
        <h2>{{registering() ? 'Create an account' : 'Log in'}}</h2>
        <p class="muted">You need an account to run and save predictions.</p>
        <div class="fields">
          @if (registering()) {
            <label>Name <input name="name" autocomplete="name" [(ngModel)]="name"></label>
          }
          <label>Email <input name="email" type="email" autocomplete="email" [(ngModel)]="email"></label>
          <label>Password
            <input name="password" type="password" [(ngModel)]="password"
              [autocomplete]="registering() ? 'new-password' : 'current-password'">
          </label>
        </div>
        @if (error()) { <p class="error" role="alert">{{error()}}</p> }
        <div class="row">
          <button type="submit" class="btn main" [disabled]="busy()">
            {{registering() ? 'Create account' : 'Log in'}}
          </button>
          <button type="button" class="btn" (click)="toggle()">
            {{registering() ? 'I have an account' : 'I need an account'}}
          </button>
        </div>
      </form>
    }
  `,
})
export class Account {
  readonly api = inject(ApiService);
  readonly registering = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  name = '';
  email = '';
  password = '';

  toggle() {
    this.registering.update(value => !value);
    this.error.set('');
  }

  submit() {
    this.busy.set(true);
    this.error.set('');
    const request = this.registering()
      ? this.api.register(this.name, this.email, this.password)
      : this.api.login(this.email, this.password);
    request.subscribe({
      next: () => { this.password = ''; this.registering.set(false); this.busy.set(false); },
      error: error => { this.error.set(errorText(error)); this.busy.set(false); },
    });
  }
}
