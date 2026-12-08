/** Stops the onboarding reminder mails, with the token from a mail's link. */
import { apiClient, call } from './client';

const endpoint = apiClient.unsubscribe[':token'].$post;

export async function unsubscribeFromReminders(token: string) {
	return call(endpoint({ param: { token } }));
}
