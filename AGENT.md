# Backend Development Guidelines – Clothing Donation Platform

## 1. Project Context

- This project is a Clothing Donation & Management Platform.
- Backend handles donor registration, authentication, donations, collection management, payments, admin operations and related business logic.
- Follow the existing Node.js, Express.js and MongoDB architecture.
- Understand the existing implementation before making changes.

## 2. Important Development Rules

- Never modify existing functionality unnecessarily.
- Never rewrite existing modules when a small targeted change is sufficient.
- Follow the existing folder structure, naming conventions and coding patterns.
- Keep code clean, modular, reusable and maintainable.
- Avoid unnecessary dependencies.
- Do not introduce duplicate logic.
- Make changes only within the scope of the requested task.
- Do not hardcode credentials, secrets, URLs or configuration values.

## 3. Backend Architecture

Follow the existing separation of responsibilities:

- **Routes:** Define API endpoints and middleware.
- **Controllers:** Handle HTTP requests and responses.
- **Services:** Contain business logic.
- **Models:** Define MongoDB schemas and database operations.
- **Middlewares:** Handle authentication, authorization, validation and other request processing.
- **Utils:** Contain reusable helper functions.
- **Config:** Manage database and application configurations.

Keep business logic out of controllers and routes.

## 4. API Development Standards

- Follow REST API conventions.
- Use the existing API prefix: `/api/v1`.
- Use appropriate HTTP methods and status codes.
- Maintain consistent request and response structures.
- Validate all incoming request data.
- Reject unexpected fields where appropriate.
- Never trust frontend validation alone.
- Avoid exposing internal database fields in API responses.
- Implement proper pagination, filtering and sorting for listing APIs.

## 5. Error Handling

- Always use the existing centralized error-handling mechanism.
- Use `asyncHandler` for asynchronous controllers.
- Use the existing `ApiError` pattern for operational errors.
- Never expose internal exception messages or sensitive server information.
- Maintain consistent error responses:

  `success`, `message`, `errorCode`, and `errors` where applicable.

- Handle MongoDB validation, duplicate-key, cast and database errors appropriately.
- Do not use unnecessary try-catch blocks when existing error middleware handles rejected promises.

## 6. Authentication & Authorization

- Never store plain-text passwords.
- Follow the existing SHA-256 pre-hashing and bcrypt password-hashing implementation.
- Use separate secrets for access and refresh tokens.
- Keep access tokens short-lived.
- Store refresh tokens securely using HttpOnly cookies.
- Validate the associated database session on protected requests.
- Implement refresh-token rotation.
- Revoke sessions during logout and password reset.
- Never allow public registration to assign admin or staff roles.
- Use authentication and role-based authorization middleware for protected APIs.
- Never trust user roles or permissions supplied by the frontend.

## 7. Database Standards

- Follow existing Mongoose schema conventions.
- Add appropriate required fields, validation, indexes and unique constraints.
- Avoid unnecessary database queries.
- Use transactions when multiple related database operations must succeed or fail together.
- Prevent duplicate records and race conditions.
- Handle database failures through centralized error handling.
- Maintain proper relationships between collections.

## 8. Security Standards

- Validate and sanitize incoming data.
- Use environment variables for sensitive configurations.
- Apply appropriate rate limiting to sensitive endpoints.
- Follow existing CORS and Helmet configurations.
- Protect against unauthorized access and privilege escalation.
- Never log passwords, access tokens, refresh tokens, OTPs or sensitive personal information.
- Follow secure cookie and JWT practices.

## 9. Environment Configuration

- Keep environment-specific values inside `.env`.
- Update `.env.example` whenever introducing a new environment variable.
- Never commit actual secrets or production credentials.
- Provide safe defaults only where appropriate.
- Validate required environment variables during application startup.

## 10. Code Quality & Testing

- Write reusable and readable code.
- Use meaningful variable, function and file names.
- Handle edge cases and failure scenarios.
- Test successful and unsuccessful API scenarios.
- Test authentication, authorization and validation failures.
- Verify existing APIs after making changes.
- Do not claim an implementation is complete without verifying it.

## 11. Final Implementation Rules

Before making changes:

1. Inspect the existing implementation.
2. Understand the related routes, controllers, services and models.
3. Identify dependencies and existing functionality.

After making changes:

1. Explain what files were modified.
2. Explain the functionality implemented.
3. Mention any new environment variables.
4. Report tests performed and their results.
5. Highlight any pending work or limitations.

**Most Important Rule:** Preserve existing functionality and architecture. Prefer minimal, targeted and secure changes over unnecessary refactoring or redesign.
