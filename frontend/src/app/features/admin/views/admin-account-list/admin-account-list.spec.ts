import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminAccountList } from './admin-account-list';

describe('AdminAccountList', () => {
  let component: AdminAccountList;
  let fixture: ComponentFixture<AdminAccountList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminAccountList],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAccountList);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
