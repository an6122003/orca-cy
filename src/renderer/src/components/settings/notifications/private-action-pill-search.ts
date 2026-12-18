import { translate } from '@/i18n/i18n'
import { translateSearchKeyword } from '../search/settings-search-keywords'
import { createLocalizedCatalog } from '@/i18n/localized-catalog'

export const getPrivateActionPillCatalog = createLocalizedCatalog(() => [
  {
    title: translate('settings.notifications.privateActionPill.label', 'Private action pill'),
    description: translate(
      'settings.notifications.privateActionPill.description',
      'When a chat or bot needs you, show a small pill instead of the details. Click it to see them.'
    ),
    keywords: [
      ...translateSearchKeyword('settings.notifications.privateActionPill.search.pill', 'pill'),
      ...translateSearchKeyword(
        'settings.notifications.privateActionPill.search.private',
        'private'
      ),
      ...translateSearchKeyword(
        'settings.notifications.privateActionPill.search.screenShare',
        'screen sharing'
      )
    ]
  }
])
