import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminAccountDetail } from './admin-account-detail';

describe('AdminAccountDetail', () => {
  let component: AdminAccountDetail;
  let fixture: ComponentFixture<AdminAccountDetail>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAccountDetail],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAccountDetail);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
