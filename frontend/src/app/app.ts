import { ChangeDetectorRef, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FEATURES, Feature } from './feature-schema';
import { Account } from './account';
import { AccidentRecord, ApiService, Features, PredictionResponse, errorText } from './api.service';
import { History } from './history';
import { Records } from './records';

interface Group { title: string; hint: string; names: string[]; fields: Feature[]; }

const GROUP_DEFS: { title: string; hint: string; names: string[] }[] = [
  { title: 'Where', hint: 'Location of the accident', names: ['Start_Lat', 'Start_Lng', 'State', 'Timezone'] },
  { title: 'When', hint: 'Month, hour and weekday. Season, weekend and rush hour fill in automatically.',
    names: ['Month', 'Hour', 'DayOfWeek', 'Season', 'Is_Weekend', 'Is_Rush_Hour'] },
  { title: 'Weather', hint: 'Conditions at the time of the accident',
    names: ['Temperature(F)', 'Wind_Chill(F)', 'Humidity(%)', 'Pressure(in)', 'Visibility(mi)',
      'Wind_Direction', 'Wind_Speed(mph)', 'Precipitation(in)', 'Weather_Condition'] },
  { title: 'Road features', hint: 'What is at or near the accident location',
    names: ['Amenity', 'Bump', 'Crossing', 'Give_Way', 'Junction', 'No_Exit', 'Railway', 'Roundabout',
      'Station', 'Stop', 'Traffic_Calming', 'Traffic_Signal', 'Turning_Loop'] },
  { title: 'Daylight', hint: 'Light conditions',
    names: ['Sunrise_Sunset', 'Civil_Twilight', 'Nautical_Twilight', 'Astronomical_Twilight'] },
];

// 0/1 inputs are shown as No / Yes buttons. The three derived inputs are computed from month, hour and weekday.
const FLAGS = new Set(['Amenity', 'Bump', 'Crossing', 'Give_Way', 'Junction', 'No_Exit', 'Railway', 'Roundabout',
  'Station', 'Stop', 'Traffic_Calming', 'Traffic_Signal', 'Turning_Loop', 'Is_Weekend', 'Is_Rush_Hour']);
const DERIVED = new Set(['Season', 'Is_Weekend', 'Is_Rush_Hour']);

const HINTS: Record<string, string> = {
  Start_Lat: 'Degrees north, for example 34.05',
  Start_Lng: 'Degrees east, negative in the US, for example -118.24',
  Month: '1 to 12',
  Hour: '0 to 23, 24-hour clock',
  DayOfWeek: '0 = Monday, 6 = Sunday',
  'Temperature(F)': 'Degrees Fahrenheit',
  'Wind_Chill(F)': 'Same as temperature if calm',
  'Humidity(%)': 'Percent',
  'Pressure(in)': 'Inches of mercury, about 29 to 31',
  'Visibility(mi)': 'Miles',
  'Wind_Speed(mph)': 'Miles per hour',
  'Precipitation(in)': 'Inches, 0 if dry',
};

interface Example { label: string; values: Record<string, number | string[]>; }
const EXAMPLES: Example[] = [
  { label: 'Clear weekday rush hour, Los Angeles', values: {
    Start_Lat: 34.05, Start_Lng: -118.24, State: ['CA'], Timezone: ['US/Pacific'],
    Month: 11, Hour: 8, DayOfWeek: 2,
    'Temperature(F)': 64, 'Wind_Chill(F)': 64, 'Humidity(%)': 55, 'Pressure(in)': 29.9, 'Visibility(mi)': 10,
    Wind_Direction: ['W', 'West', 'CALM'], 'Wind_Speed(mph)': 6, 'Precipitation(in)': 0,
    Weather_Condition: ['Clear', 'Fair'], Junction: 1, Traffic_Signal: 1, Crossing: 1,
    Sunrise_Sunset: ['Day'], Civil_Twilight: ['Day'], Nautical_Twilight: ['Day'], Astronomical_Twilight: ['Day'] } },
  { label: 'Rainy Friday night, Houston', values: {
    Start_Lat: 29.76, Start_Lng: -95.37, State: ['TX'], Timezone: ['US/Central'],
    Month: 3, Hour: 22, DayOfWeek: 4,
    'Temperature(F)': 58, 'Wind_Chill(F)': 58, 'Humidity(%)': 94, 'Pressure(in)': 29.7, 'Visibility(mi)': 2,
    Wind_Direction: ['S', 'SSE', 'South'], 'Wind_Speed(mph)': 12, 'Precipitation(in)': 0.1,
    Weather_Condition: ['Rain', 'Light Rain'],
    Sunrise_Sunset: ['Night'], Civil_Twilight: ['Night'], Nautical_Twilight: ['Night'], Astronomical_Twilight: ['Night'] } },
  { label: 'Dry Sunday afternoon, Chicago', values: {
    Start_Lat: 41.88, Start_Lng: -87.63, State: ['IL'], Timezone: ['US/Central'],
    Month: 7, Hour: 15, DayOfWeek: 6,
    'Temperature(F)': 82, 'Wind_Chill(F)': 82, 'Humidity(%)': 48, 'Pressure(in)': 30.0, 'Visibility(mi)': 10,
    Wind_Direction: ['N', 'North', 'CALM'], 'Wind_Speed(mph)': 9, 'Precipitation(in)': 0,
    Weather_Condition: ['Clear', 'Fair', 'Partly Cloudy'], Crossing: 1, Stop: 1,
    Sunrise_Sunset: ['Day'], Civil_Twilight: ['Day'], Nautical_Twilight: ['Day'], Astronomical_Twilight: ['Day'] } },
];

@Component({
  selector: 'app-root',
  imports: [FormsModule, Account, Records, History],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  readonly fields = FEATURES;
  readonly groups: Group[] = this.buildGroups();
  readonly examples = EXAMPLES;
  readonly sevInfo: Record<number, string> = {
    1: 'Least impact on traffic',
    2: 'Short to moderate delay',
    3: 'Longer delay',
    4: 'Greatest impact on traffic',
  };
  // GitHub Pages only hosts the page, so there is no API behind it.
  readonly deployedStatic = window.location.hostname.endsWith('.github.io');
  readonly view = signal<'predict' | 'records' | 'history'>('predict');
  values: Record<string, string | number | null> = {};
  loading = false;
  error = '';
  result: PredictionResponse | null = null;
  source: AccidentRecord | null = null;
  readonly api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);

  constructor() {
    this.resetValues();
    if (!this.deployedStatic) this.api.restoreSession();
  }

  private buildGroups(): Group[] {
    const used = new Set<string>();
    const groups: Group[] = GROUP_DEFS.map(g => {
      g.names.forEach(n => used.add(n));
      const fields = g.names
        .map(n => FEATURES.find(f => f.name === n))
        .filter((f): f is Feature => !!f);
      return { ...g, fields };
    }).filter(g => g.fields.length > 0);
    const rest = FEATURES.filter(f => !used.has(f.name));
    if (rest.length) groups.push({ title: 'Other inputs', hint: '', names: rest.map(f => f.name), fields: rest });
    return groups;
  }

  private resetValues() {
    this.values = {};
    for (const field of this.fields) this.values[field.name] = FLAGS.has(field.name) ? 0 : null;
  }

  trackField(_index: number, field: Feature) { return field.name; }

  isFlag(field: Feature) { return FLAGS.has(field.name); }
  isDerived(field: Feature) { return DERIVED.has(field.name); }
  hint(field: Feature) { return HINTS[field.name] ?? ''; }
  labelOf(field: Feature) { return field.label.replace(/\s*\(0 or 1\)\s*$/, ''); }
  setFlag(name: string, v: number) { this.values[name] = v; }
  showDerived(field: Feature) {
    const v = this.values[field.name];
    if (this.isFlag(field)) return v === 1 ? 'Yes' : 'No';
    return v === null || v === '' ? 'Set the month' : String(v);
  }

  private has(name: string) {
    const v = this.values[name];
    return v !== null && v !== '' && Number.isFinite(Number(v));
  }

  /** Keeps Season, Is_Weekend and Is_Rush_Hour consistent with month, hour and weekday, as in training. */
  recalc() {
    if (this.has('DayOfWeek')) {
      this.values['Is_Weekend'] = Number(this.values['DayOfWeek']) >= 5 ? 1 : 0;
    }
    if (this.has('DayOfWeek') && this.has('Hour')) {
      const weekday = Number(this.values['DayOfWeek']) < 5;
      this.values['Is_Rush_Hour'] =
        weekday && [7, 8, 9, 16, 17, 18].includes(Number(this.values['Hour'])) ? 1 : 0;
    }
    if (this.has('Month')) {
      const m = Number(this.values['Month']);
      const season = [12, 1, 2].includes(m) ? 'Winter'
        : [3, 4, 5].includes(m) ? 'Spring'
        : [6, 7, 8].includes(m) ? 'Summer' : 'Fall';
      const options = this.fields.find(f => f.name === 'Season')?.options ?? [];
      if (options.includes(season)) this.values['Season'] = season;
    }
  }

  loadExample(index: number) {
    const example = EXAMPLES[index];
    this.clearForm();
    for (const field of this.fields) {
      const wanted = example.values[field.name];
      if (wanted === undefined) continue;
      if (field.kind === 'category') {
        const options = field.options ?? [];
        const prefs = Array.isArray(wanted) ? wanted : [String(wanted)];
        this.values[field.name] = prefs.find(p => options.includes(p)) ?? options[0] ?? null;
      } else if (typeof wanted === 'number') {
        let v = wanted;
        if (field.min !== undefined) v = Math.max(v, field.min);
        if (field.max !== undefined) v = Math.min(v, field.max);
        this.values[field.name] = v;
      }
    }
    this.recalc();
  }

  clearForm() { this.error = ''; this.result = null; this.source = null; this.resetValues(); }

  /** Copies a dataset record into the form. */
  useRecord(record: AccidentRecord) {
    this.clearForm();
    for (const field of this.fields) this.values[field.name] = record.features[field.name] ?? null;
    this.source = record;
    this.view.set('predict');
  }

  get sev(): number { return Number(this.result?.prediction); }
  get probs(): { sev: number; p: number }[] {
    return (this.result?.probabilities ?? []).map((p, i) => ({ sev: i + 1, p }));
  }
  pct(p: number) { return (p * 100).toFixed(1) + '%'; }

  submit() {
    this.error = ''; this.result = null;
    if (this.deployedStatic) {
      this.error = 'This GitHub Pages demo has no API. Run the full stack for predictions.';
      return;
    }
    if (!this.api.user()) {
      this.error = 'Log in at the top of the page to run a prediction.';
      return;
    }
    const payload: Features = {};
    for (const field of this.fields) {
      const value = this.values[field.name];
      if (value === null || value === '') {
        this.error = `Enter a value for ${field.label}`; return;
      }
      if (field.kind === 'number') {
        const numeric = Number(value);
        if (!Number.isFinite(numeric)) {
          this.error = `Invalid number for ${field.label}`; return;
        }
        if ((field.min !== undefined && numeric < field.min) ||
            (field.max !== undefined && numeric > field.max)) {
          this.error = `Out-of-range value for ${field.label}`; return;
        }
        payload[field.name] = numeric;
      } else {
        payload[field.name] = String(value);
      }
    }
    this.loading = true;
    this.api.predict(payload).subscribe({
      // Without zone.js, Angular must be told to redraw after an API response.
      next: result => { this.result = result; this.loading = false; this.cdr.markForCheck(); },
      error: err => {
        this.error = errorText(err);
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }
}
