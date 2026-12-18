/** Orca Cy is a personal fork of Orca. Its identity lives here, and in the JSON twin the packaging
 *  scripts read, so upstream merges touch few lines. */
export const ORCA_CY_IDENTITY = {
  productName: 'Orca Cy',
  releaseRepoOwner: 'an6122003',
  releaseRepoName: 'orca-cy',
  macAppId: 'com.annguyen.orcacy',
  macExecutableName: 'Orca',
  macTeamId: 'QUV7VD99GR',
  macNotaryKeychainProfile: 'orca-cy'
} as const

export const ORCA_CY_PRODUCT_NAME = ORCA_CY_IDENTITY.productName
export const ORCA_CY_MAC_APP_ID = ORCA_CY_IDENTITY.macAppId
export const ORCA_CY_RELEASE_REPO = `${ORCA_CY_IDENTITY.releaseRepoOwner}/${ORCA_CY_IDENTITY.releaseRepoName}`
export const ORCA_CY_REPO_URL = `https://github.com/${ORCA_CY_RELEASE_REPO}`
export const ORCA_CY_ISSUES_URL = `${ORCA_CY_REPO_URL}/issues/`

// Fork releases are `<upstream version>-cy.<N>` and form the fork's stable line.
const ORCA_CY_RELEASE_VERSION = /^\d+\.\d+\.\d+-cy\.(?:0|[1-9]\d*)$/

export function isOrcaCyReleaseVersion(version: string): boolean {
  return ORCA_CY_RELEASE_VERSION.test(version.trim().replace(/^v/i, ''))
}
