import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminProfileSummary } from './admin-profile-summary';

describe('AdminProfileSummary', () => {
  let component: AdminProfileSummary;
  let fixture: ComponentFixture<AdminProfileSummary>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AdminProfileSummary],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminProfileSummary);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
