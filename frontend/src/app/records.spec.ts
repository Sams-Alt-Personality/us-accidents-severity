import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Records } from './records';

it('cancels the earlier list request when a filter changes', async () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(Records);
  const http = TestBed.inject(HttpTestingController);
  await fixture.whenStable();
  const first = http.expectOne(request => request.params.get('state') === '');

  fixture.componentInstance.state = 'TX';
  fixture.componentInstance.load(1);
  expect(first.cancelled).toBe(true);

  http.expectOne(request => request.params.get('state') === 'TX')
    .flush({ items: [], total: 0, page: 1, pages: 1 });
  expect(fixture.componentInstance.page()?.total).toBe(0);
  http.verify();
});
