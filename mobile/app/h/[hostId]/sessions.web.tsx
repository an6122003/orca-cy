import { MobileSessionsViewScreen } from '../../../src/sessions-view/MobileSessionsViewScreen'

// Render screen directly: native sibling imports a shell module that throws in browsers, and manifest imports every route.
export default function MobileSessionsViewRoute() {
  return <MobileSessionsViewScreen />
}
