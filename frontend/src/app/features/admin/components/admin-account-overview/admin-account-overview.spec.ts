import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminAccountOverview } from './admin-account-overview';

describe('AdminAccountOverview', () => {
  let component: AdminAccountOverview;
  let fixture: ComponentFixture<AdminAccountOverview>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAccountOverview],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAccountOverview);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
