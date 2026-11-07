declare namespace CookieSessionInterfaces {
  interface CookieSessionObject {
    sessionId?: string;
    csrf?: string;
    oauthState?: string;
    oauthVerifier?: string;
    oauthNext?: string;
  }
}
