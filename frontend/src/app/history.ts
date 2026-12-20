import { Component, OnInit, inject, signal } from '@angular/core';
import { ApiService, SavedPrediction, errorText } from './api.service';

@Component({
  selector: 'app-history',
  styleUrl: './panels.css',
  template: `
    <section class="panel">
      <h2>My predictions</h2>
      <p class="muted">Your latest 20 predictions, saved by the PHP API. Times are in UTC.</p>
      @if (error()) { <p class="error" role="alert">{{error()}}</p> }
      @if (items(); as list) {
        <div class="scroll">
          <table>
            <thead><tr><th>No.</th><th>Saved</th><th>State</th><th>Weather</th><th>Severity</th><th>Probability</th></tr></thead>
            <tbody>
              @for (item of list; track item.id) {
                <tr>
                  <td>{{item.id}}</td><td>{{item.created_at}}</td>
                  <td>{{item.input['State']}}</td><td>{{item.input['Weather_Condition']}}</td>
                  <td>{{item.severity}}</td><td>{{percent(item)}}</td>
                </tr>
              } @empty { <tr><td colspan="6">No predictions yet.</td></tr> }
            </tbody>
          </table>
        </div>
      }
    </section>
  `,
})
export class History implements OnInit {
  private api = inject(ApiService);
  readonly items = signal<SavedPrediction[] | null>(null);
  readonly error = signal('');

  ngOnInit() {
    this.api.predictions().subscribe({
      next: data => this.items.set(data.items),
      error: error => this.error.set(errorText(error)),
    });
  }

  percent(item: SavedPrediction) {
    const p = item.probabilities[item.severity - 1];
    return p === undefined ? '' : `${(p * 100).toFixed(1)}%`;
  }
}
