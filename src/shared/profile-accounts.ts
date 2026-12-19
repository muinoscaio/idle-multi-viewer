/** An email found in a profile's saved browser data, grouped by the game site that stored it. */
export interface DetectedProfileAccount {
  host: string;
  emails: string[];
}

/** Emails detected in one hub profile's partitions (best effort: not every game stores its email). */
export interface DetectedProfileAccounts {
  profileId: string;
  accounts: DetectedProfileAccount[];
}
