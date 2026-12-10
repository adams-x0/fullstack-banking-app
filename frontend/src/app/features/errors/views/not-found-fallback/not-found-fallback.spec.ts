import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NotFoundFallback } from './not-found-fallback';

describe('NotFoundFallback', () => {
  let component: NotFoundFallback;
  let fixture: ComponentFixture<NotFoundFallback>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NotFoundFallback],
    }).compileComponents();

    fixture = TestBed.createComponent(NotFoundFallback);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
