import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-route-unavailable',
  standalone: true,
  templateUrl: './route-unavailable.html',
  styleUrl: './route-unavailable.css',
})
export class RouteUnavailable {
  private readonly route = inject(ActivatedRoute);
  protected readonly heading = this.route.snapshot.title ?? 'Feature unavailable';
}
