import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { authInterceptor } from './api.service';
import { App } from './app';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let http: HttpTestingController;
  let page: HTMLElement;

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors([authInterceptor])), provideHttpClientTesting()],
    });
    fixture = TestBed.createComponent(App);
    http = TestBed.inject(HttpTestingController);
    page = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  async function logIn() {
    fixture.componentInstance.api.login('user@example.com', 'test-pass-1').subscribe();
    http.expectOne('/api/login').flush({
      token: 'abc', user: { id: 1, name: 'Test User', email: 'user@example.com' },
    });
    await fixture.whenStable();
  }

  it('shows the title and all 36 inputs', () => {
    expect(page.querySelector('h1')?.textContent).toContain('Severity Prediction');
    expect(fixture.componentInstance.fields.length).toBe(36);
  });

  it('derives season, weekend and rush hour', () => {
    const app = fixture.componentInstance;
    Object.assign(app.values, { Month: 12, Hour: 8, DayOfWeek: 2 });
    app.recalc();
    expect([app.values['Season'], app.values['Is_Weekend'], app.values['Is_Rush_Hour']]).toEqual(['Winter', 0, 1]);
    app.values['DayOfWeek'] = 6;
    app.recalc();
    expect([app.values['Is_Weekend'], app.values['Is_Rush_Hour']]).toEqual([1, 0]);
  });

  it('asks for a login before predicting', () => {
    fixture.componentInstance.loadExample(0);
    fixture.componentInstance.submit();
    expect(fixture.componentInstance.error).toContain('Log in');
  });

  it('sends the token and shows the prediction', async () => {
    await logIn();
    expect(page.textContent).toContain('Test User');
    fixture.componentInstance.loadExample(1);
    fixture.componentInstance.submit();
    const request = http.expectOne('/api/predict');
    expect(request.request.headers.get('Authorization')).toBe('Bearer abc');
    expect(Object.keys(request.request.body).length).toBe(36);
    request.flush({ id: 7, prediction: 2, task: 'classification', probabilities: [0.1, 0.7, 0.1, 0.1] });
    await fixture.whenStable();
    expect(page.querySelector('.sevbox b')?.textContent).toBe('2');
  });

  it('shows API errors and ends a rejected session', async () => {
    await logIn();
    fixture.componentInstance.loadExample(0);
    fixture.componentInstance.submit();
    http.expectOne('/api/predict').flush({ error: 'Log in to continue' }, { status: 401, statusText: 'Unauthorized' });
    await fixture.whenStable();
    expect(page.querySelector('.error')?.textContent).toContain('Log in to continue');
    expect(fixture.componentInstance.api.user()).toBeNull();
  });
});
