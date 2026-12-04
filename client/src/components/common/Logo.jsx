import { Link } from 'react-router-dom'
import { APP_NAME } from '../../utils/constants.js'

export default function Logo({ onClick }) {
  return (
    <Link to="/" onClick={onClick} className="brand">
      <img src="/favicon.svg" alt="" width="36" height="36" />
      <span>{APP_NAME}</span>
    </Link>
  )
}
