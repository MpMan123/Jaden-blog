import Image from 'next/image';
import { LockOutlined } from '@ant-design/icons';
import avatar from '../../public/Logo.jpg';

const adminPath = `${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/admin/`;
const label = process.env.NEXT_PUBLIC_CMS_ENABLED === '1' ? 'Admin sign in' : 'Admin information';

export default function AdminAvatarLink({ compact = false }) {
  const size = compact ? 40 : 64;

  return (
    <a
      href={adminPath}
      aria-label={label}
      title={label}
      className={`group relative block shrink-0 overflow-hidden rounded-sm border border-outline-variant bg-surface-container-high hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-safe:transition-colors ${compact ? 'size-10' : 'size-16'}`}
    >
      <Image
        src={avatar}
        alt=""
        width={size}
        height={size}
        className="size-full object-cover grayscale group-hover:grayscale-0 group-focus-visible:grayscale-0 motion-safe:transition-[filter] motion-safe:duration-150"
      />
      <span aria-hidden="true"
        className={`absolute right-0 bottom-0 flex items-center gap-1 border-t border-l border-primary/40 bg-surface px-1 py-0.5 font-label-code leading-none text-primary ${compact ? 'text-[10px]' : 'text-[9px]'}`}>
        <LockOutlined />
        {!compact && 'Admin'}
      </span>
    </a>
  );
}
