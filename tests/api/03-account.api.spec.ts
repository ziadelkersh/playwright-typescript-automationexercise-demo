import { API_MESSAGES } from '../../api/types';
import { buildTestAccount, expect, test, toAccountPayload } from '../../fixtures/fixtures';

/**
 * API checks for the account lifecycle: create, read back, duplicate, delete.
 *
 * This is the API-side proof of the same behaviour scenario 1 checks through the
 * UI. Every account created here is deleted by the accountTracker fixture, even
 * when an assertion fails, so the demo site is left as it was found.
 */
test.describe('Account API', () => {
  test('POST /api/createAccount creates an account that GET /api/getUserDetailByEmail returns', async ({
    apiClient,
    accountTracker,
  }) => {
    const account = buildTestAccount();
    accountTracker.track(account.email, account.password);

    const created = await apiClient.createAccount(toAccountPayload(account));
    // The docs say "Response Code: 201". The HTTP status is 200 - the 201 lives in
    // the body. Both are asserted so the divergence is recorded, not assumed.
    expect(created.httpStatus, 'createAccount HTTP status').toBe(200);
    expect(created.body.responseCode).toBe(201);
    expect(created.body.message).toBe(API_MESSAGES.userCreated);

    const detail = await apiClient.getUserDetailByEmail(account.email);
    expect(detail.httpStatus).toBe(200);
    expect(detail.body.responseCode).toBe(200);
    expect(detail.body.user).toMatchObject({
      name: account.name,
      email: account.email,
      title: account.title,
      birth_day: account.birthDay,
      birth_month: account.birthMonth,
      birth_year: account.birthYear,
      first_name: account.firstName,
      last_name: account.lastName,
      company: account.company,
      address1: account.address1,
      address2: account.address2,
      country: account.country,
      state: account.state,
      city: account.city,
      zipcode: account.zipcode,
    });
  });

  test('POST /api/createAccount refuses an email that already exists', async ({ apiClient, accountTracker }) => {
    const account = buildTestAccount();
    accountTracker.track(account.email, account.password);

    const first = await apiClient.createAccount(toAccountPayload(account));
    expect(first.body.responseCode).toBe(201);

    const second = await apiClient.createAccount(toAccountPayload(account));
    expect(second.body.responseCode).toBe(400);
    expect(second.body.message).toBe(API_MESSAGES.emailAlreadyExists);
  });

  test('DELETE /api/deleteAccount removes the account and the read-back reports 404', async ({
    apiClient,
    accountTracker,
  }) => {
    const account = buildTestAccount();
    accountTracker.track(account.email, account.password);
    await apiClient.createAccount(toAccountPayload(account));

    const deleted = await apiClient.deleteAccount(account.email, account.password);
    expect(deleted.httpStatus).toBe(200);
    expect(deleted.body.responseCode).toBe(200);
    expect(deleted.body.message).toBe(API_MESSAGES.accountDeleted);

    const detail = await apiClient.getUserDetailByEmail(account.email);
    expect(detail.body.responseCode).toBe(404);
    expect(detail.body.message).toBe('Account not found with this email, try another email!');
  });

  test('DELETE /api/deleteAccount on an account that no longer exists reports 404', async ({
    apiClient,
    accountTracker,
  }) => {
    const account = buildTestAccount();
    accountTracker.track(account.email, account.password);
    await apiClient.createAccount(toAccountPayload(account));
    await apiClient.deleteAccount(account.email, account.password);

    const second = await apiClient.deleteAccount(account.email, account.password);
    expect(second.body.responseCode).toBe(404);
    expect(second.body.message).toBe(API_MESSAGES.accountNotFound);
  });

  test('GET /api/getUserDetailByEmail without the email parameter returns the documented 400', async ({
    apiClient,
  }) => {
    const response = await apiClient.getUserDetailWithoutEmail();

    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(400);
    expect(response.body.message).toBe(API_MESSAGES.emailParameterMissing);
  });
});

test.describe('Account update API', () => {
  test('PUT /api/updateAccount changes the stored account', async ({ apiClient, accountTracker }) => {
    const account = buildTestAccount();
    accountTracker.track(account.email, account.password);
    await apiClient.createAccount(toAccountPayload(account));

    const updated = {
      ...toAccountPayload(account),
      company: 'Expleo Updated',
      city: 'Pune',
    };

    const response = await apiClient.updateAccount(updated);
    expect(response.httpStatus).toBe(200);
    expect(response.body.responseCode).toBe(200);
    expect(response.body.message).toBe(API_MESSAGES.userUpdated);

    // The update must be persisted, not just acknowledged.
    const detail = await apiClient.getUserDetailByEmail(account.email);
    expect(detail.body.user.company).toBe('Expleo Updated');
    expect(detail.body.user.city).toBe('Pune');
  });
});
