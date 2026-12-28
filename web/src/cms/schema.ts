// The CMS content model: every page of the site, its sections, and the fields an admin can edit.
// Defaults are the site's built-in copy; whatever an admin saves in /admin/pages overrides them.
// Text fields can use {placeholders} such as {savingsRate} or {musdSupply}; they are filled from Site settings.

export type Field =
  | { key: string; label: string; type: 'text' | 'textarea' | 'url'; help?: string }
  | { key: string; label: string; type: 'number'; help?: string; step?: number }
  | { key: string; label: string; type: 'select'; options: string[]; help?: string }
  | { key: string; label: string; type: 'list'; itemLabel: string; fields: Field[]; help?: string; max?: number }

export interface Section { id: string; label: string; help?: string; fields: Field[]; defaults: Record<string, unknown> }
export interface PageDef { id: string; label: string; path: string; help: string; sections: Section[] }

const t = (key: string, label: string, help?: string): Field => ({ key, label, type: 'text', help })
const ta = (key: string, label: string, help?: string): Field => ({ key, label, type: 'textarea', help })
const url = (key: string, label: string, help?: string): Field => ({ key, label, type: 'url', help })
const num = (key: string, label: string, help?: string, step = 0.01): Field => ({ key, label, type: 'number', help, step })
const sel = (key: string, label: string, options: string[]): Field => ({ key, label, type: 'select', options })
const list = (key: string, label: string, itemLabel: string, fields: Field[], max = 20): Field => ({ key, label, type: 'list', itemLabel, fields, max })

const ICONS = ['dollar', 'stack', 'vault', 'bolt', 'sprout', 'moss', 'swap']
const STAT_FORMATS = ['percent', 'compact', 'usd-compact', 'usd-price', 'plain']
const RISKS = ['Core', 'Medium', 'Advanced']
const statFields = [t('label', 'Label'), t('value', 'Value', 'A number, or a {placeholder} from Site settings'), sel('format', 'Shown as', STAT_FORMATS), t('suffix', 'After the number'), t('prefix', 'Before the number')]
const linkFields = [t('label', 'Text'), url('href', 'Link', 'A page like /app/earn, or a full https:// address')]

export const PAGES: PageDef[] = [
  {
    id: 'home', label: 'Homepage', path: '/', help: 'The landing page visitors see first.',
    sections: [
      {
        id: 'hero', label: 'Hero', help: 'Top of the page: headline, button and the four rates.',
        fields: [t('title', 'Headline'), t('subPrefix', 'Second line, before the highlight'), t('subHighlight', 'Second line, highlighted part'),
          ta('text', 'Description'), t('ctaLabel', 'Button text'), url('ctaHref', 'Button link'), list('stats', 'Rates under the button', 'Rate', statFields, 4)],
        defaults: {
          title: 'Idle stablecoins, now on payroll', subPrefix: 'Earn, stake and swap with', subHighlight: 'VaultStake',
          text: 'Pick a rate, pick your risk, and watch the balance tick up with every block. Your keys stay in your wallet the whole time.',
          ctaLabel: 'Open App', ctaHref: '/app/earn',
          stats: [
            { label: 'Moss Savings Rate', value: '{savingsRate}', format: 'percent', suffix: 'APY', prefix: '' },
            { label: 'stmUSD', value: '{stakedRate}', format: 'percent', suffix: 'APY', prefix: '' },
            { label: 'Fixed Yield', value: '{fixedRate}', format: 'percent', suffix: 'APY', prefix: '' },
            { label: 'Vaults', value: '{vaultsUpTo}', format: 'percent', suffix: 'APY', prefix: 'Up to' },
          ],
        },
      },
      { id: 'assets', label: 'Coins and tokens strip', help: 'The scrolling row of assets. Which assets appear is set in Coins and tokens.', fields: [], defaults: {} },
      {
        id: 'products', label: 'Products', help: 'The big smUSD card and the four cards under it.',
        fields: [t('title', 'Section title'),
          list('cards', 'Product cards', 'Card', [sel('icon', 'Icon', ICONS), t('name', 'Name'), t('title', 'Title'), ta('text', 'Description'),
            t('ctaLabel', 'Button text'), url('ctaHref', 'Button link'), list('stats', 'Figures', 'Figure', statFields, 3)], 9)],
        defaults: {
          title: 'Five ways to put a dollar to work',
          cards: [
            { icon: 'dollar', name: 'smUSD', title: 'A balance that grows every 12 seconds', text: 'Deposit mUSD and get smUSD back. It grows at the Moss Savings Rate with every block, and you can take it out whenever you want.', ctaLabel: 'Get smUSD', ctaHref: '/app/earn',
              stats: [{ label: 'Moss Savings Rate', value: '{savingsRate}', format: 'percent', suffix: 'APY' }, { label: 'Network', value: 'Sepolia testnet', format: 'plain' }] },
            { icon: 'stack', name: 'Fixed Yield', title: 'Know your rate before you commit', text: 'The rate is set the moment you supply and stays put until the end date. No surprises in between.', ctaLabel: 'Open Fixed Yield', ctaHref: '/app/earn',
              stats: [{ label: 'Fixed Yield', value: '{fixedRate}', format: 'percent', suffix: 'APY' }] },
            { icon: 'vault', name: 'Vaults', title: 'Let a curator spread the risk', text: 'One deposit of USDC, USDT or mUSD, split across lending markets that a curator picks and caps.', ctaLabel: 'Supply stablecoins', ctaHref: '/app/earn',
              stats: [{ label: 'Vaults', value: '{vaultsUpTo}', format: 'percent', suffix: 'APY', prefix: 'Up to' }] },
            { icon: 'bolt', name: 'stmUSD', title: 'Back the borrowers, earn more', text: 'Your stablecoins fund loans taken against staked MOSS. More risk than savings, and a higher rate to match.', ctaLabel: 'Open stmUSD', ctaHref: '/app/earn',
              stats: [{ label: 'stmUSD', value: '{stakedRate}', format: 'percent', suffix: 'APY' }, { label: 'Tokens', value: 'Test only', format: 'plain' }] },
            { icon: 'sprout', name: 'Ecosystem Rewards', title: 'Bonus tokens from projects on VaultStake', text: 'Supply mUSD and collect tokens and points from teams building on top of the protocol.', ctaLabel: 'See rewards', ctaHref: '/app/earn',
              stats: [{ label: 'Canopy Rewards', value: '6.02', format: 'percent', suffix: 'APY' }, { label: 'Root Points', value: '4.4', format: 'percent', suffix: 'APY' }] },
          ],
        },
      },
      {
        id: 'convert', label: 'Convert band', help: 'The swap section with the two figures.',
        fields: [t('title', 'Headline'), ta('text', 'Description'), list('stats', 'Figures', 'Figure', statFields, 3),
          t('ctaLabel', 'Button text'), url('ctaHref', 'Button link'), t('linkLabel', 'Small link text'), url('linkHref', 'Small link')],
        defaults: {
          title: 'One USDC in, one mUSD out', text: 'Swap either way at exactly 1:1, with no fee and no slippage. mUSD is your way into savings, fixed rates and rewards.',
          stats: [{ label: 'Rate', value: '1:1', format: 'plain' }, { label: 'mUSD', value: 'Free test token', format: 'plain' }],
          ctaLabel: 'Get mUSD', ctaHref: '/app/convert', linkLabel: 'About this demo', linkHref: '/about',
        },
      },
      {
        id: 'moss', label: 'MOSS card', help: 'The governance token card with the wheel.',
        fields: [t('title', 'Headline'), ta('text1', 'First paragraph'), ta('text2', 'Second paragraph'), t('ctaLabel', 'Button text'), url('ctaHref', 'Button link'),
          list('stats', 'Figures', 'Figure', statFields, 3)],
        defaults: {
          title: 'MOSS gives holders a say, and a yield',
          text1: 'MOSS holders vote on rates, new vaults and risk limits. Stake your MOSS and the rewards for voting arrive on their own.',
          text2: 'Need cash without selling? Borrow mUSD against the MOSS you have staked, and keep earning while you do.',
          ctaLabel: 'Stake MOSS', ctaHref: '/app/stake',
          stats: [{ label: 'MOSS', value: 'Test token, no value', format: 'plain' }, { label: 'MOSS stake rate', value: '{mossStakeRate}', format: 'percent', suffix: 'APY' }],
        },
      },
      {
        id: 'highlights', label: 'Highlights', help: 'Article cards.',
        fields: [t('title', 'Section title'), list('articles', 'Articles', 'Article', [t('title', 'Title'), ta('text', 'Summary'), url('href', 'Link'), t('tag', 'Category'), t('date', 'Date')], 9)],
        defaults: {
          title: 'From the VaultStake desk',
          articles: [
            { title: 'Fixed or variable: which rate fits you?', text: 'A fixed rate is locked until a date. A variable rate moves with demand but lets you leave any time. Here is how to choose.', href: '#', tag: 'Getting started', date: 'December 4, 2026' },
            { title: 'What a vault curator actually does', text: 'Curators pick the lending markets a vault can use, set caps on each one and add time delays before any change goes live.', href: '#', tag: 'Vaults', date: 'November 20, 2026' },
            { title: 'Where mUSD’s savings rate comes from', text: 'The rate is paid from fees that borrowers pay to the protocol. When borrowing demand rises, the rate can rise with it.', href: '#', tag: 'Protocol', date: 'November 9, 2026' },
          ],
        },
      },
      {
        id: 'newsletter', label: 'Newsletter', help: 'The email sign-up box at the bottom.',
        fields: [t('title', 'Headline'), ta('text', 'Description'), t('placeholder', 'Email box hint'), t('button', 'Button text'), t('done', 'Message after subscribing')],
        defaults: {
          title: 'Rate changes, straight to your inbox', text: 'One short email when a rate moves or a new vault opens. Nothing else.',
          placeholder: 'Email address', button: 'Subscribe', done: 'You’re subscribed. Check your inbox to confirm.',
        },
      },
    ],
  },
  {
    id: 'layout', label: 'Header and footer', path: '/', help: 'The menu at the top and the footer, on every public page.',
    sections: [
      {
        id: 'header', label: 'Header menu',
        fields: [t('yieldLabel', 'Dropdown menu label'), list('yieldLinks', 'Dropdown links', 'Link', [t('label', 'Title'), t('note', 'Short note'), url('href', 'Link')], 8),
          t('stakeLabel', 'Second menu item'), url('stakeHref', 'Second menu item link'), t('swapLabel', 'Third menu item'), url('swapHref', 'Third menu item link'),
          t('launchLabel', 'Open App button text'), url('launchHref', 'Open App button link')],
        defaults: {
          yieldLabel: 'Earn',
          yieldLinks: [
            { label: 'Moss Savings Rate', note: 'Variable, withdraw any time', href: '/app/earn' },
            { label: 'Fixed Yield', note: 'Rate locked to a date', href: '/app/earn' },
            { label: 'Vaults', note: 'Curated stablecoin strategies', href: '/app/earn' },
            { label: 'stmUSD', note: 'Risk capital for MOSS borrowers', href: '/app/earn' },
          ],
          stakeLabel: 'Stake', stakeHref: '/app/stake', swapLabel: 'Swap', swapHref: '/app/convert', launchLabel: 'Open App', launchHref: '/app/earn',
        },
      },
      {
        id: 'footer', label: 'Footer',
        fields: [ta('blurb', 'Text under the logo'), list('columns', 'Link columns', 'Column', [t('title', 'Column title'), list('links', 'Links', 'Link', linkFields, 10)], 5), t('fine', 'Small print')],
        defaults: {
          blurb: 'Savings, staking and swaps for stablecoin holders. Your keys never leave your wallet.',
          columns: [
            { title: 'Products', links: [{ label: 'Savings', href: '/app/earn' }, { label: 'Fixed Yield', href: '/app/earn' }, { label: 'Vaults', href: '/app/earn' }, { label: 'Stake', href: '/app/stake' }, { label: 'Swap', href: '/app/convert' }] },
            { title: 'VaultStake', links: [{ label: 'About this project', href: '/about' }, { label: 'Terms of use', href: '/terms' }, { label: 'Highlights', href: '#highlights' }, { label: 'Admin', href: '/admin' }] },
          ],
          fine: 'VaultStake is an independent testnet demo on Sepolia. It uses test tokens with no real value, is not affiliated with any other protocol, and nothing here is financial advice.',
        },
      },
    ],
  },
  {
    id: 'earn', label: 'App: Earn', path: '/app/earn', help: 'Savings, Fixed Yield and the table of opportunities.',
    sections: [
      { id: 'intro', label: 'Page heading', fields: [list('chips', 'Small labels above the title', 'Label', [t('text', 'Text')], 4), t('title', 'Title'), ta('text', 'Description')],
        defaults: { chips: [{ text: 'Sepolia testnet' }, { text: 'Test tokens only' }], title: 'Choose how hard your dollars work', text: 'VaultStake gives you non-custodial access to mUSD and the products built on it. Several strategies, one place.' } },
      { id: 'savings', label: 'Moss Savings card', fields: [t('badge', 'Badge'), t('title', 'Title'), ta('text', 'Description'), t('rate', 'Rate', 'Number or {placeholder}'), sel('risk', 'Risk', RISKS), t('button', 'Button text')],
        defaults: { badge: 'Testnet vault', title: 'Moss Savings', text: 'smUSD gives you the Moss Savings Rate with instant withdrawals and no fees. The rate is variable and paid from protocol revenue.', rate: '{savingsRate}', risk: 'Core', button: 'Supply' } },
      { id: 'fixed', label: 'Fixed Yield card', fields: [t('badge', 'Badge'), t('title', 'Title'), ta('text', 'Description'), t('rate', 'Rate', 'Number or {placeholder}'), t('maturity', 'Maturity date'), sel('risk', 'Risk', RISKS), t('button', 'Button text')],
        defaults: { badge: 'Fixed yield', title: 'Fixed Yield', text: 'Your rate is locked when you supply. Hold to the maturity date to receive it. Leaving early gives back what you put in, without the interest.', rate: '{fixedRate}', maturity: '30 Jun 2027', risk: 'Core', button: 'Supply' } },
      { id: 'opportunities', label: 'Earn opportunities table',
        fields: [t('title', 'Section title'), list('rows', 'Rows', 'Opportunity', [t('name', 'Name'), t('action', 'Action line'), t('symbol', 'Token symbol', 'Its real logo is found from this, like USDC or ETH'), url('logo', 'Logo link (optional)', 'A full https:// image link. Use it for VaultStake tokens that are not on exchanges'), t('network', 'Network'), sel('risk', 'Risk', RISKS),
          num('rate', 'Rate %', 'Leave empty for points only'), num('rate30', '30-day rate %'), num('tvl', 'TVL in USD', undefined, 1)], 30)],
        defaults: {
          title: 'Earn opportunities',
          rows: [
            { name: 'DAI Savings', action: 'Supply DAI', symbol: 'DAI', network: 'Ethereum', risk: 'Core', rate: 4.25, rate30: 4.25, tvl: 2140000000 },
            { name: 'ETH Staking', action: 'Stake ETH', symbol: 'ETH', network: 'Ethereum', risk: 'Core', rate: 3.1, rate30: 3.2, tvl: 812000000 },
            { name: 'USDe Yield', action: 'Supply USDe', symbol: 'USDe', network: 'Ethereum', risk: 'Medium', rate: 6.02, rate30: 7.4, tvl: 214600000 },
            { name: 'WBTC Lending', action: 'Supply WBTC', symbol: 'WBTC', network: 'Ethereum', risk: 'Medium', rate: 0.85, rate30: 0.9, tvl: 98000000 },
            { name: 'USDT Savings', action: 'Supply USDT', symbol: 'USDT', network: 'Ethereum', risk: 'Medium', rate: 5.1, rate30: 5.7, tvl: 61900000 },
            { name: 'USDC Risk Capital', action: 'Supply USDC', symbol: 'USDC', network: 'Arbitrum One', risk: 'Advanced', rate: 11.4, rate30: 18.2, tvl: 5200000 },
            { name: 'ARB Rewards', action: 'Supply ARB', symbol: 'ARB', network: 'Arbitrum One', risk: 'Advanced', rate: 9.3, rate30: 21.6, tvl: 88300000 },
          ],
        } },
    ],
  },
  {
    id: 'stake', label: 'App: Stake MOSS', path: '/app/stake', help: 'Staking form, reward choices and the stats panel.',
    sections: [
      { id: 'intro', label: 'Page heading', fields: [list('chips', 'Small labels above the title', 'Label', [t('text', 'Text')], 4), t('title', 'Title'), ta('text', 'Description')],
        defaults: { chips: [{ text: 'Sepolia testnet' }, { text: 'Test tokens only' }], title: 'Stake MOSS', text: 'Stake MOSS to take part in governance and earn rewards. You can borrow mUSD against staked MOSS later.' } },
      { id: 'rewards', label: 'Reward choices', fields: [t('legend', 'Heading'), list('items', 'Rewards', 'Reward', [t('label', 'Name'), t('note', 'Note'), num('apy', 'APY %')], 6)],
        defaults: { legend: 'Choose your reward', items: [{ label: 'mUSD', note: 'Paid in mUSD', apy: 11.2 }, { label: 'Canopy', note: 'Paid in CNPY tokens', apy: 9.8 }] } },
      { id: 'side', label: 'Stats panel', fields: [list('rows', 'Rows', 'Row', [t('label', 'Label'), t('value', 'Value', 'Text or {placeholder}')], 8)],
        defaults: { rows: [{ label: 'Stake rate', value: '{mossStakeRate:percent} APY' }, { label: 'Network', value: 'Sepolia testnet' }, { label: 'Rewards paid in', value: 'Test tokens' }] } },
    ],
  },
  {
    id: 'convert', label: 'App: Convert', path: '/app/convert', help: 'The stablecoin converter.',
    sections: [
      { id: 'intro', label: 'Page heading', fields: [list('chips', 'Small labels above the title', 'Label', [t('text', 'Text')], 4), t('title', 'Title'), ta('text', 'Description')],
        defaults: { chips: [{ text: '1:1 exchange rate' }, { text: 'Sepolia testnet' }], title: 'Swap stablecoins at 1:1', text: 'Move between stablecoins with confidence. Conversions settle at a fixed 1:1 rate, with no fees and no slippage.' } },
      { id: 'widget', label: 'Converter', fields: [t('convertTab', 'First tab'), t('bridgeTab', 'Second tab'), t('network', 'Network label'), t('bridgeNetwork', 'Network label on second tab'), t('review', 'Button when connected')],
        defaults: { convertTab: 'Convert', bridgeTab: 'Bridge', network: 'Sepolia testnet', bridgeNetwork: 'Sepolia testnet', review: 'Review' } },
    ],
  },
  {
    id: 'portfolio', label: 'App: Portfolio', path: '/app/portfolio', help: 'Wallet overview, product cards and protocol statistics.',
    sections: [
      { id: 'connect', label: 'Connect banner', help: 'Shown before a wallet is connected.', fields: [t('highlight', 'Highlighted words'), t('title', 'Rest of the title'), ta('text', 'Description'), t('button', 'Button text')],
        defaults: { highlight: 'Connect your wallet', title: 'to see your balances and get started', text: 'Your portfolio, open positions and available assets appear here once you connect.', button: 'Connect wallet' } },
      { id: 'assets', label: 'Coins and tokens table', fields: [t('title', 'Section title')], defaults: { title: 'Supported coins and tokens' } },
      { id: 'cards', label: 'Product cards', fields: [t('title', 'Section title'), list('items', 'Cards', 'Card', [sel('icon', 'Icon', ICONS), t('name', 'Name'), t('badge', 'Badge', 'Text or {placeholder}'), ta('text', 'Description'), sel('risk', 'Risk', RISKS), t('cta', 'Button text'), url('href', 'Button link')], 6)],
        defaults: { title: 'Earn with VaultStake', items: [
          { icon: 'dollar', name: 'smUSD', badge: '{savingsRate}%', text: 'The Moss Savings Rate, the base rate for stablecoins on VaultStake.', risk: 'Core', cta: 'Open smUSD', href: '/app/earn' },
          { icon: 'vault', name: 'Vaults', badge: 'up to {vaultsUpTo}%', text: 'Spread USDC, USDT or mUSD across curated lending markets.', risk: 'Medium', cta: 'Open Vaults', href: '/app/earn' },
          { icon: 'moss', name: 'Stake MOSS', badge: '{mossStakeRate}%', text: 'Stake MOSS to vote, earn rewards and borrow mUSD.', risk: 'Advanced', cta: 'Open staking', href: '/app/stake' },
        ] } },
      { id: 'stats', label: 'Protocol statistics', fields: [t('title', 'Section title'), list('items', 'Tiles', 'Tile', [t('label', 'Label'), t('value', 'Value', 'Text or {placeholder}')], 12)],
        defaults: { title: 'About this demo', items: [
          { label: 'Network', value: 'Sepolia testnet' }, { label: 'Tokens', value: 'Test tokens, no real value' },
          { label: 'Moss Savings Rate', value: '{savingsRate}%' }, { label: 'MOSS stake rate', value: '{mossStakeRate}%' },
        ] } },
    ],
  },
  {
    id: 'about', label: 'About and terms', path: '/about', help: 'The About page and the Terms page, linked from the footer and the testnet notice.',
    sections: [
      { id: 'about', label: 'About page',
        fields: [t('title', 'Title'), ta('intro', 'What VaultStake is'), ta('testnet', 'Testnet notice'), t('owner', 'Who runs it', 'Your name or team name'), t('contact', 'Contact', 'An email address or a link'), ta('independent', 'Independence note')],
        defaults: {
          title: 'About VaultStake',
          intro: 'VaultStake is an independent demo of a stablecoin savings app. You can supply test tokens to vaults, watch them earn a rate, stake, swap and withdraw, all on the Sepolia test network.',
          testnet: 'Everything here runs on Sepolia, a public Ethereum test network. The tokens are free test tokens from the site’s faucet and have no real value. Never send real funds to these contracts.',
          owner: '', contact: '',
          independent: 'VaultStake is its own project. It is not affiliated with, endorsed by, or a copy of any other protocol, wallet or company.',
        } },
      { id: 'terms', label: 'Terms page', fields: [t('title', 'Title'), ta('body', 'Terms')],
        defaults: { title: 'Terms of use', body: 'VaultStake is experimental software provided as is, for testing and learning only. It runs on a test network with tokens that have no value. Rates shown are set by the site’s admin for the demo and can change at any time. Nothing on this site is financial advice. Your wallet signs every transaction, and VaultStake never holds your keys.' } },
    ],
  },
  {
    id: 'settings', label: 'Site settings', path: '/', help: 'Brand name and the protocol figures that {placeholders} use everywhere.',
    sections: [
      { id: 'brand', label: 'Brand', fields: [t('name', 'Site name', 'Shown next to the logo and in the browser tab'), t('tagline', 'Browser tab tagline')],
        defaults: { name: 'VaultStake', tagline: 'put your stablecoins to work' } },
      { id: 'protocol', label: 'Protocol figures', help: 'Change a number here and every {placeholder} that uses it updates.',
        fields: [num('savingsRate', 'Moss Savings Rate % — {savingsRate}'), num('stakedRate', 'stmUSD rate % — {stakedRate}'), num('fixedRate', 'Fixed Yield % — {fixedRate}'),
          num('vaultsUpTo', 'Best vault rate % — {vaultsUpTo}'), num('musdSupply', 'mUSD supply — {musdSupply}', undefined, 1), num('musdCollateral', 'mUSD collateral, USD — {musdCollateral}', undefined, 1),
          num('smusdSupply', 'smUSD supply — {smusdSupply}', undefined, 1), num('stmusdSupply', 'stmUSD supply — {stmusdSupply}', undefined, 1), num('mossPrice', 'MOSS price, USD — {mossPrice}', undefined, 0.0001),
          num('mossMcap', 'MOSS market cap, USD — {mossMcap}', undefined, 1), num('mossStakeRate', 'MOSS stake rate % — {mossStakeRate}'), num('years', 'Years running — {years}', undefined, 1)],
        defaults: { savingsRate: 4.25, stakedRate: 9.3, fixedRate: 5.1, vaultsUpTo: 11.4, musdSupply: 0, musdCollateral: 0, smusdSupply: 0,
          stmusdSupply: 0, mossPrice: 0, mossMcap: 0, mossStakeRate: 11.2, years: 0 } },
    ],
  },
]

export const pageById = (id: string) => PAGES.find(p => p.id === id)
export const sectionDef = (page: string, section: string) => pageById(page)?.sections.find(s => s.id === section)
