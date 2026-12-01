/** Projects named in aired guest roles. Former employers marked "ex-" are not listed. */
export interface GuestBrand {
  name: string;
  logo: string;
  guest: string;
  mark: string;
}

export const guestBrands: GuestBrand[] = [
  { name: 'AlphaGEMs', logo: '/brands/alphagems.jpg', guest: 'CrypSaf', mark: 'AlphaGEMs' },
  { name: 'AP Collective', logo: '/brands/ap-collective.jpg', guest: '0xAbhiP', mark: 'AP Collective' },
  { name: 'Blockworks', logo: '/brands/blockworks.jpg', guest: 'BigNillCollect', mark: 'Blockworks' },
  { name: 'Bubblemaps', logo: '/brands/bubblemaps.png', guest: 'Deebs_DeFi', mark: 'Bubblemaps' },
  { name: 'Claynosaurz', logo: '/brands/claynosaurz.jpg', guest: 'AndrewAsksHow', mark: 'Claynosaurz' },
  { name: 'Clutch Markets / StonkBrokers', logo: '/brands/stonkbrokers.jpg', guest: 'OxSimpleFarmer', mark: 'Clutch Markets' },
  { name: 'Entropy Advisors', logo: '/brands/entropy-advisors.png', guest: 'tomwanhh', mark: 'Entropy Advisors' },
  { name: 'Katana', logo: '/brands/katana.jpg', guest: 'mfisher10x', mark: 'Katana' },
  { name: 'Mezzanine', logo: '/brands/mezzanine.jpg', guest: 'phtevenstrong', mark: 'Mezzanine' },
  { name: 'Mosh', logo: '/brands/mosh.png', guest: 'justinbebis', mark: 'Mosh' },
  { name: 'Nova Gaming Guild', logo: '/brands/nova-gaming-guild.jpg', guest: 'marcellovtv', mark: 'Nova Gaming Guild' },
  { name: 'OpenSea', logo: '/brands/opensea.jpg', guest: 'zjbrenner', mark: 'OpenSea' },
  { name: 'PonderCorp', logo: '/brands/pondercorp.jpg', guest: 'berdyn', mark: 'PonderCorp' },
  { name: 'SlopCash', logo: '/brands/slopcash.jpg', guest: 'mil_itia', mark: 'SlopCash' },
  { name: 'State of Blocks', logo: '/brands/state-of-blocks.jpg', guest: 'that1618guy', mark: 'Stateofblocks' },
  { name: 'Umia Finance', logo: '/brands/umia.jpg', guest: 'nftboi_', mark: 'Umia Finance' },
  { name: 'Vano', logo: '/brands/vano.jpg', guest: 'thegreatola', mark: 'Vano' },
  { name: 'Zona', logo: '/brands/zona.png', guest: 'DataLust_xyz', mark: 'Zona' }
];
