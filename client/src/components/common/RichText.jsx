import { Fragment } from 'react'
import { Link } from 'react-router-dom'

const tokens = /(?<![\p{L}\p{N}_#])#([\p{L}\p{N}_]{1,48})(?![\p{L}\p{N}_])|(?<![\w@])@([a-z0-9_]{3,32})(?!\w)/giu

export default function RichText({ text, tags = [], mentions = [], fallbackTo }) {
  function plain(value, key) {
    if (!value) return null
    return fallbackTo ? <Link key={key} to={fallbackTo} className="hover:text-primary">{value}</Link> : <Fragment key={key}>{value}</Fragment>
  }
  const parts = []
  let offset = 0
  for (const match of text.matchAll(tokens)) {
    const [value, hashtag, username] = match
    const category = hashtag?.normalize('NFC').toLowerCase()
    const account = username?.toLowerCase()
    const to = category && tags.includes(category) ? '/explore?q=' + encodeURIComponent('#' + category)
      : account && mentions.includes(account) ? '/profile/' + account : null
    if (!to) continue
    parts.push(plain(text.slice(offset, match.index), 'text:' + offset))
    parts.push(<Link key={match.index} to={to} className="font-semibold text-primary hover:underline">{value}</Link>)
    offset = match.index + value.length
  }
  return <>{parts}{plain(text.slice(offset), 'text:' + offset)}</>
}
