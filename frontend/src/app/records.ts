import { Component, OnInit, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { KeyValuePipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { AccidentRecord, ApiService, RecordPage, errorText } from './api.service';
import { FEATURES } from './feature-schema';

@Component({
  selector: 'app-records',
  imports: [FormsModule, KeyValuePipe],
  styleUrl: './panels.css',
  template: `
    <section class="panel">
      <h2>Accident records</h2>
      <p class="muted">A 2,000-record sample of the cleaned research dataset, with the recorded severity.</p>
      <div class="fields">
        <label>State
          <select name="state" [(ngModel)]="state" (ngModelChange)="load(1)">
            <option value="">All states</option>
            @for (option of states; track option) { <option>{{option}}</option> }
          </select>
        </label>
        <label>Severity
          <select name="severity" [(ngModel)]="severity" (ngModelChange)="load(1)">
            <option value="">All levels</option>
            @for (level of ['1', '2', '3', '4']; track level) { <option>{{level}}</option> }
          </select>
        </label>
      </div>
      @if (error()) { <p class="error" role="alert">{{error()}}</p> }
      @if (selected(); as record) {
        <article class="detail">
          <h3>{{record.city}}, {{record.state}}: severity {{record.severity}}</h3>
          <p class="muted">{{record.id}}, started {{record.start_time}}</p>
          <dl>
            @for (item of record.features | keyvalue; track item.key) {
              <div><dt>{{item.key}}</dt><dd>{{item.value}}</dd></div>
            }
          </dl>
          <div class="row">
            <button type="button" class="btn main" (click)="useRecord.emit(record)">Use in prediction form</button>
            <button type="button" class="btn" (click)="selected.set(null)">Close</button>
          </div>
        </article>
      }
      @if (page(); as data) {
        <div class="scroll">
          <table>
            <thead><tr><th>Started</th><th>Place</th><th>Weather</th><th>Severity</th><th></th></tr></thead>
            <tbody>
              @for (item of data.items; track item.id) {
                <tr>
                  <td>{{item.start_time}}</td><td>{{item.city}}, {{item.state}}</td>
                  <td>{{item.weather}}</td><td>{{item.severity}}</td>
                  <td>
                    <button type="button" class="btn" (click)="open(item.id)"
                      [attr.aria-label]="'Details for ' + item.id">Details</button>
                  </td>
                </tr>
              } @empty { <tr><td colspan="5">No records match these filters.</td></tr> }
            </tbody>
          </table>
        </div>
        <div class="row">
          <button type="button" class="btn" [disabled]="data.page <= 1" (click)="load(data.page - 1)">Previous</button>
          <span>Page {{data.page}} of {{data.pages}} ({{data.total}} records)</span>
          <button type="button" class="btn" [disabled]="data.page >= data.pages" (click)="load(data.page + 1)">Next</button>
        </div>
      }
    </section>
  `,
})
export class Records implements OnInit {
  private api = inject(ApiService);
  private listRequest?: Subscription;
  readonly useRecord = output<AccidentRecord>();
  readonly states = FEATURES.find(f => f.name === 'State')?.options ?? [];
  readonly page = signal<RecordPage | null>(null);
  readonly selected = signal<AccidentRecord | null>(null);
  readonly error = signal('');
  state = '';
  severity = '';

  ngOnInit() { this.load(1); }

  load(page: number) {
    this.error.set('');
    this.selected.set(null);
    // Cancel the previous request, so a slow reply cannot replace the newer list.
    this.listRequest?.unsubscribe();
    this.listRequest = this.api.records(page, this.state, this.severity).subscribe({
      next: data => this.page.set(data),
      error: error => this.error.set(errorText(error)),
    });
  }

  open(id: string) {
    this.api.record(id).subscribe({
      next: record => this.selected.set(record),
      error: error => this.error.set(errorText(error)),
    });
  }
}
