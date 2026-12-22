import { Pressable, StyleSheet, Text } from 'react-native';

type FloatingCreateButtonProps = {
  title: string;
  onPress: () => void;
};

export default function FloatingCreateButton({
  title,
  onPress,
}: FloatingCreateButtonProps) {
  return (
    <Pressable
      style={({ pressed }) => [
        styles.floatingButton,
        pressed && styles.pressed,
      ]}
      onPress={onPress}
    >
      <Text style={styles.floatingButtonText}>+ {title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  floatingButton: {
    position: 'absolute',
    bottom: 90,
    right: 20,
    backgroundColor: '#2563EB',
    paddingHorizontal: 24,
    paddingVertical: 16,
    borderRadius: 30,
    elevation: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    zIndex: 200,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  floatingButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});