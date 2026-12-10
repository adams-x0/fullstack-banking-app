import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IndividualApplication } from './individual-application';

describe('IndividualApplication', () => {
  let component: IndividualApplication;
  let fixture: ComponentFixture<IndividualApplication>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [IndividualApplication],
    }).compileComponents();

    fixture = TestBed.createComponent(IndividualApplication);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
