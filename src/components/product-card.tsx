
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

type ProductCardProps = {
  name: string;
  category: string;
  variantCount: number;
  menuVisible: boolean;
  onMenuPress: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddVariant: () => void;
  onDetailsPress: () => void;
};

export default function ProductCard({
  name,
  category,
  variantCount,
  menuVisible,
  onMenuPress,
  onEdit,
  onDelete,
  onAddVariant,
  onDetailsPress,
}: ProductCardProps) {
  return (
    <View style={styles.container}>
      <View style={styles.productInfo}>
        <Pressable onPress={onDetailsPress}>
          <Text style={styles.productName}>{name}</Text>
        </Pressable>

        <Text style={styles.category}>{category}</Text>
        <Text style={styles.variant}>
          {variantCount} {variantCount === 1 ? 'Variant' : 'Variants'}
        </Text>
      </View>

      <View style={styles.actions}>
        <Pressable
          style={styles.addVariant}
          onPress={onAddVariant}
          hitSlop={5}
        >
          <Ionicons name="add" size={16} color="#2563EB" />
          <Text style={styles.addVariantText}>Add Variant</Text>
        </Pressable>

        <View style={styles.menuContainer}>
          <Pressable
            style={styles.menuButton}
            onPress={onMenuPress}
            hitSlop={5}
          >
            <Ionicons name="ellipsis-horizontal" size={18} color="#64748B" />
          </Pressable>

          {menuVisible && (
            <View style={styles.dropdown}>
              <Pressable style={styles.dropdownItem} onPress={onEdit}>
                <Ionicons name="create-outline" size={16} color="#2563EB" />
                <Text style={styles.editText}>Edit</Text>
              </Pressable>

              <View style={styles.dropdownDivider} />

              <Pressable style={styles.dropdownItem} onPress={onDelete}>
                <Ionicons name="trash-outline" size={16} color="#DC2626" />
                <Text style={styles.deleteText}>Delete</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 14,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  productInfo: {
    flex: 1,
    paddingRight: 8,
  },
  productName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0F172A',
  },
  category: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 4,
  },
  variant: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 8,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  addVariant: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#2563EB',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  addVariantText: {
    fontSize: 12,
    color: '#2563EB',
    fontWeight: '500',
  },
  menuContainer: {
    position: 'relative',
    zIndex: 10,
  },
  menuButton: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 6,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  dropdown: {
    position: 'absolute',
    top: 38,
    right: 0,
    width: 130,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingVertical: 5,
    zIndex: 20,
    elevation: 5,
  },
  dropdownItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    gap: 8,
  },
  dropdownDivider: {
    height: 1,
    backgroundColor: '#E2E8F0',
  },
  editText: {
    color: '#2563EB',
    fontSize: 13,
  },
  deleteText: {
    color: '#DC2626',
    fontSize: 13,
  },
});
