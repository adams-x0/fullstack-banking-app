import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom, pluck } from 'rxjs';
import { APP_ROUTES } from '../constants/app-routes';
import type { SessionUser } from '../models/session-user.model';
import type { UserRole } from '../models/user-role.model';
import { AuthService } from './auth.service';
import { Observable } from 'rxjs';
import { map } from 'rxjs';
import { httpResource } from '@angular/common/http';
import { Injector } from '@angular/core';

/**
 * Holds the signed-in user for the whole app.
 *
 * Navigation reads `role()` to decide which links to show. The login feature
 * should call `setUser()` with the user returned by AuthService.login() (and on
 * start-up with AuthService.getCurrentUser()), after checking the role with
 * `isUserRole()` from user-role.model.ts.
 */
@Injectable({ providedIn: 'root' })
export class SessionService {
  //private readonly auth = inject(AuthService); //TODO: commenting this out is stopgap measure to prevent circular dependency runtime error
  private readonly router = inject(Router);

  private readonly currentUser = signal<SessionUser | null>(null);

  //TODO: clear sessionstorage when needed?

  readonly user = this.currentUser.asReadonly(); //surprisingly this isn't needed to compile, my substitute function did work
  readonly role = computed<UserRole | null>(() => this.currentUser()?.role ?? null); //must be kept for compatibility it seems
  readonly isAuthenticated = computed(() => this.currentUser() !== null); //must be kept for compatibility (for showing logout button or not)

  getRole() {
    /*
    let foobar2 = sessionStorage.getItem("user");
    if (foobar2) {
      return JSON.parse(foobar2).role;
    } else {
      let foobar = this.auth.getCurrentUser();
      foobar.subscribe({
        next: (x) => {
          this.setUser(x as SessionUser);
          sessionStorage.setItem("user", JSON.stringify(x as SessionUser));
          return (x as SessionUser).role;
        }
      })
    }
      */

    return this.getUser().role;
  }
/*
  user() {
    return this.getUser();
  }
    */

  getUser() {
    //let auth = inject(AuthService)
    let auth = this.injector.get(AuthService)
    let foobar = sessionStorage.getItem("user");
    /*
    this.auth.getCurrentUser().subscribe({
      next: (x) => {
        console.log(x as SessionUser);
      }
    });
    */
    if (foobar != null) {
      return JSON.parse(foobar);
    } else {
      let foo2 = auth.getCurrentUser();
      foo2.subscribe({
        next: (x) => {
          return x as SessionUser;
        }
      })
    }
  }

  initUser(x : SessionUser) {
    this.setUser(x);
    sessionStorage.setItem("user", JSON.stringify(x));
  }

  isItAuthenticated() {
    //let auth = inject(AuthService);
    let auth = this.injector.get(AuthService)
    if (sessionStorage.getItem("user")) {
      return new Observable((subscriber) => {
        subscriber.next(true);
      });
    } else {
      let foobar = auth.getCurrentUser();
      foobar.subscribe({
        next: (x) => {
          this.setUser(x as SessionUser);
          sessionStorage.setItem("user", JSON.stringify(x as SessionUser));
        }
      })
      return foobar.pipe(
        map((x) => x != null)
      )
    }
  }




/*
  async afterConstructor() {
    this.setUser(await firstValueFrom(this.auth.getCurrentUser()) as SessionUser);
  }
    */

  constructor(private injector: Injector) {
    let auth = this.injector.get(AuthService);
    let foobar = sessionStorage.getItem("user");
    if (foobar != null) {
      this.setUser(JSON.parse(foobar));
    } else {
      let foo2 = auth.getCurrentUser();
      foo2.subscribe({
        next: (x) => {
          this.setUser(x as SessionUser);
          sessionStorage.setItem("user", JSON.stringify(x as SessionUser));
        }
      })
    }
  }

  //TODO: should I use sessionstorage here?
  setUser(user: SessionUser | null): void {
    //console.log(user); //debug
    this.currentUser.set(user);
    //console.log(this.isAuthenticated()); //debug
  }

  clear(): void {
    //console.log("clear"); //debug
    //console.log(this.user); //debug
    this.setUser(null);
    sessionStorage.clear(); //added
  }

  /**
   * Ends the Spring session through AuthService.logout() (csrfInterceptor adds
   * the CSRF token), clears the local user, and returns to the sign-in page.
   * The local session is cleared even if the request fails, e.g. because the
   * session had already expired.
   */
  async logout(): Promise<void> {
    let auth = this.injector.get(AuthService);
    try {
      await firstValueFrom(auth.logout(), { defaultValue: undefined });
    } catch {
      // Nothing else to do: the user is signed out locally either way.
    }
    this.clear();
    await this.router.navigateByUrl(APP_ROUTES.login);
  }

  loginHelper(theInput : SessionUser) {
    this.clear();
    this.initUser(theInput);
  }

  handleSessionExpiration() {
    this.clear();
  }


    //hopefully this doesn't run until after the constructor, thus guaranteeing that authentication status check doesn't take shorter than authstatus retrieval
  //appears not to have worked
  /*
  checkAuthStatus() : boolean {
    if (this.authStatus == null) {
      this.firstLoadUser.subscribe({
        next: (x) => {
          if (x != null) {
            this.authStatus = true;
          } else {
            this.authStatus = false;
          }
        }
      })
    }
    return this.authStatus as boolean;
  }
    */

  //TODO: is ngOnInit the right one to use?
  //TODO: is object.assign the right way to do this?
  //TODO: what is the right way to convert authuser to sessionuser?
  //TODO: does subscribe stall until a value is returned or just resolve instantly?
  //TODO: test if this triggrs on page refresh? (one thread suggests that it does: https://stackoverflow.com/questions/76869824/why-is-ngoninit-not-triggered-on-page-refresh-in-one-component-but-it-is-trig)
  //TODO: it seems that typing in a new URL erases sessionservice data, and constructor runs when role guard calls but this doesn't, do I need to look into that?
  /*
  ngOnInit() {
    console.log("init"); //debug
    //let foobar = {} as SessionUser;
    this.auth.getCurrentUser().subscribe({
      next: (x) => {
        //foobar = x as SessionUser; //TODO: does this work? //TODO: is this necessary?
        //foobar.role = x.role as UserRole;
        //foobar.userId = x.userId;
        //foobar.username = x.username;
        this.setUser(x as SessionUser);
      }
    });
    //this.setUser(foobar);
    /*
    let foobar = {} as SessionUser;
    this.currentUser.set(toSignal(this.auth.getCurrentUser()));
    */
    /*
    let foobar = { } as SessionUser;
    this.auth.getCurrentUser().subscribe({
      next(x) {
        foobar.role = x.role as UserRole;
        foobar.userId = x.userId;
        foobar.username = x.username;
        this.currentUser = foobar;
      }
    })
    */
    /*
    this.auth.getCurrentUser().subscribe({
      next(x) {
        this.setUser(
          Object.assign(
            x,
            UserRole : x.role()
          )
        )
      }
    })
    */
    /*
    let foobar : SessionUser;
    this.auth.getCurrentUser
    foo
    this.setUser(
      Object.assign( 
        this.auth.getCurrentUser(), 
        role : this.auth.getCurrentUser().role()
      )
    );
  } */
   /*
  constructor() {
    //this.firstLoadUser = this.auth.getCurrentUser() as Observable<SessionUser | null>; //TODO: null necessary here?

    /*
    //this.pending.set(true);
    //console.log("constructor");
    //if sessionStorage
    this.auth.getCurrentUser().subscribe({
      next: (x) => {
        this.setUser(x as SessionUser);
        //this.firstLoadUserConcrete = x as SessionUser;
        //this.pending.set(false);
        console.log("constructor here"); //debug
      }
    });
  } */
   /*
  checkAuthStatus2() : Observable<boolean> {
    return this.firstLoadUser.pipe(
      map((x) => x != null)
    );
  }
    */
     /*
  role() {
    return this.getRole();
  }
    */
}

