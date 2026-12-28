import { Link } from '@tanstack/react-router'

/** A plain notice on every page: this is a testnet demo with test tokens, run independently. */
export function TestnetNotice() {
  return (
    <div className="testnet-notice" role="note">
      <strong>Testnet demo.</strong> VaultStake runs on Sepolia with free test tokens that have no real value. Independent project. <Link to="/about">About</Link>
    </div>
  )
}
