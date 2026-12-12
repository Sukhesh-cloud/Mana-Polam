import {
  Bug,
  Droplets,
  Package,
  Pickaxe,
  Sprout,
  Tractor,
  Truck,
  Users,
  Wheat,
  Wrench,
} from 'lucide-react';
import type { ExpenseCategoryCode } from '../domain/types';

export function CategoryIcon({
  code,
  className = 'w-5 h-5',
}: {
  code: ExpenseCategoryCode;
  className?: string;
}) {
  switch (code) {
    case 'seeds':
      return <Sprout className={className} />;
    case 'labour':
      return <Users className={className} />;
    case 'fertilizers':
      return <Pickaxe className={className} />;
    case 'pesticides':
      return <Bug className={className} />;
    case 'machinery':
      return <Tractor className={className} />;
    case 'irrigation':
      return <Droplets className={className} />;
    case 'harvesting':
      return <Wheat className={className} />;
    case 'post_harvesting':
      return <Package className={className} />;
    case 'transportation':
      return <Truck className={className} />;
    case 'miscellaneous':
    default:
      return <Wrench className={className} />;
  }
}
