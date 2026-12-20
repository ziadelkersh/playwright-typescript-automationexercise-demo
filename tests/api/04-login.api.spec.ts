import { API_MESSAGES } from '../../api/types';
import { expect, test } from '../../fixtures/fixtures';
import { uniqueEmail } from '../../utils/email';

/**
 * API checks for POST /api/verifyLogin.
 *
 * The endpoint is a credential check, not a session: it never sets a cookie, and
 * "User not found!" is returned for both a wrong password and an unknown email.
 * That is the documented behaviour (API 10) and the assertions say so exactly.
 */
test.describe('Verify login API', () => {
  test('POST /api/verifyLogin accepts the right credentials', async ({ apiClient, registeredUser }) => {
    const response = await apiClient.verifyLogin(registeredUser.email, registeredUser.password);

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(200);
    expect(response.body.message).toBe(API_MESSAGES.userExists);
  });

  test('POST /api/verifyLogin rejects a wrong password with 404 User not found!', async ({
    apiClient,
    registeredUser,
  }) => {
    const response = await apiClient.verifyLogin(registeredUser.email, 'WrongPassword!1');

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(404);
    expect(response.body.message).toBe(API_MESSAGES.userNotFound);
  });

  test('POST /api/verifyLogin rejects an unknown email with the same 404', async ({ apiClient }) => {
    const response = await apiClient.verifyLogin(uniqueEmail('unknown'), 'Str0ng!Pass2026');

    expect(response.body.responseCode).toBe(404);
    expect(response.body.message).toBe(API_MESSAGES.userNotFound);
  });

  test('POST /api/verifyLogin without the email parameter returns the documented 400', async ({ apiClient }) => {
    const response = await apiClient.verifyLoginWithoutEmail('Str0ng!Pass2026');

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(400);
    expect(response.body.message).toBe(API_MESSAGES.loginParameterMissing);
  });

  test('DELETE /api/verifyLogin is rejected as an unsupported method', async ({ apiClient }) => {
    const response = await apiClient.deleteVerifyLogin();

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(405);
    expect(response.body.message).toBe(API_MESSAGES.methodNotSupported);
  });
});
