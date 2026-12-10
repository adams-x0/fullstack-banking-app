import { ComponentFixture, TestBed } from '@angular/core/testing';
import { JointApplication } from './joint-application';

describe('JointApplication', () => {
  let component: JointApplication;
  let fixture: ComponentFixture<JointApplication>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [JointApplication],
    }).compileComponents();

    fixture = TestBed.createComponent(JointApplication);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
