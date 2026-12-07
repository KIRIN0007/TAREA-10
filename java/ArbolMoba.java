import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/** Entrena un árbol CART por videojuego y exporta las reglas al sitio. */
public final class ArbolMoba {
    private static final String[] GAMES = {"dota2", "mlbb"};
    private static final List<String> CLASSES = List.of("Apoyo", "Defensivo", "Ofensivo");
    private static final List<Feature> FEATURES = List.of(
        new Feature("hp", "Vida", 1),
        new Feature("mana", "Maná", 1),
        new Feature("attack", "Ataque", 0.1),
        new Feature("move_speed", "Velocidad", 1)
    );
    private static final double EPSILON = 1e-12;

    record Feature(String key, String label, double step) {}
    record Hero(String name, String game, int label, double[] values) {}
    record Candidate(int feature, double threshold, double gain) {}
    record Node(int id, int[] counts, int label, Candidate split, Node left, Node right) {
        int size() {
            return Arrays.stream(counts).sum();
        }

        int predict(double[] values) {
            if (split == null) {
                return label;
            }
            Node next = values[split.feature] <= split.threshold ? left : right;
            return next.predict(values);
        }

        String toJson() {
            String basic = "{\"id\":" + id + ",\"samples\":" + size()
                + ",\"prediction\":\"" + CLASSES.get(label) + "\",\"counts\":" + Arrays.toString(counts);
            if (split == null) {
                return basic + "}";
            }
            return basic + ",\"feature\":\"" + FEATURES.get(split.feature).key
                + "\",\"threshold\":" + split.threshold + ",\"left\":" + left.toJson()
                + ",\"right\":" + right.toJson() + "}";
        }
    }

    /** Cada entrenamiento crea sus propios identificadores y reglas. */
    private static final class Trainer {
        private final int maxDepth;
        private final int minLeaf;
        private int nextId = 1;

        Trainer(int maxDepth, int minLeaf) {
            this.maxDepth = maxDepth;
            this.minLeaf = minLeaf;
        }

        Node grow(List<Hero> rows, int depth) {
            int id = nextId++;
            int[] counts = new int[CLASSES.size()];
            rows.forEach(hero -> counts[hero.label]++);
            int label = majority(counts);
            double impurity = gini(counts, rows.size());
            if (depth == maxDepth || rows.size() < 2 * minLeaf || impurity < EPSILON) {
                return new Node(id, counts, label, null, null, null);
            }

            Candidate best = findSplit(rows, counts, impurity);
            if (best == null) {
                return new Node(id, counts, label, null, null, null);
            }
            List<Hero> left = new ArrayList<>();
            List<Hero> right = new ArrayList<>();
            for (Hero hero : rows) {
                List<Hero> side = hero.values[best.feature] <= best.threshold ? left : right;
                side.add(hero);
            }
            return new Node(id, counts, label, best, grow(left, depth + 1), grow(right, depth + 1));
        }

        private Candidate findSplit(List<Hero> rows, int[] counts, double impurity) {
            Candidate best = null;
            int size = rows.size();
            for (int feature = 0; feature < FEATURES.size(); feature++) {
                int index = feature;
                List<Hero> ordered = rows.stream()
                    .sorted(Comparator.comparingDouble(hero -> hero.values[index]))
                    .toList();
                int[] left = new int[CLASSES.size()];
                int[] right = counts.clone();
                for (int i = 0; i < size - 1; i++) {
                    Hero hero = ordered.get(i);
                    left[hero.label]++;
                    right[hero.label]--;
                    int leftSize = i + 1;
                    int rightSize = size - leftSize;
                    double value = hero.values[index];
                    double next = ordered.get(i + 1).values[index];
                    if (leftSize < minLeaf || rightSize < minLeaf || value == next) {
                        continue;
                    }
                    double weighted = (leftSize * gini(left, leftSize) + rightSize * gini(right, rightSize)) / size;
                    double gain = impurity - weighted;
                    if (gain > EPSILON && (best == null || gain > best.gain + EPSILON)) {
                        best = new Candidate(index, value + (next - value) / 2, gain);
                    }
                }
            }
            return best;
        }
    }

    static int majority(int[] counts) {
        int result = 0;
        for (int i = 1; i < counts.length; i++) {
            if (counts[i] > counts[result]) {
                result = i;
            }
        }
        return result;
    }

    static double gini(int[] counts, int total) {
        double squared = 0;
        for (int count : counts) {
            double proportion = (double) count / total;
            squared += proportion * proportion;
        }
        return 1 - squared;
    }

    public static void main(String[] args) throws IOException {
        Path csv = Path.of(args.length > 0 ? args[0] : "data/heroes.csv");
        Path splitCsv = Path.of(args.length > 1 ? args[1] : "data/split.csv");
        Path output = Path.of(args.length > 2 ? args[2] : "public/data/tree.json");
        int maxDepth = args.length > 3 ? Integer.parseInt(args[3]) : 4;
        int minLeaf = args.length > 4 ? Integer.parseInt(args[4]) : 4;
        int seed = args.length > 5 ? Integer.parseInt(args[5]) : 42;
        if (maxDepth < 1 || minLeaf < 1) {
            throw new IllegalArgumentException("La profundidad y el mínimo por hoja deben ser positivos.");
        }
        List<Hero> heroes = loadHeroes(csv);
        Map<String, String> partition = loadPartition(splitCsv);
        if (partition.size() != heroes.size()) {
            throw new IllegalArgumentException("El archivo de partición no coincide con el padrón de héroes.");
        }

        Map<String, String> models = new LinkedHashMap<>();
        System.out.println("MOBA Lab | Árbol CART en Java");
        System.out.printf("Profundidad máxima: %d | mínimo por hoja: %d | semilla de la partición: %d%n",
            maxDepth, minLeaf, seed);
        for (String game : GAMES) {
            List<Hero> rows = heroes.stream().filter(hero -> hero.game.equals(game)).toList();
            List<Hero> train = new ArrayList<>();
            List<Hero> test = new ArrayList<>();
            for (Hero row : rows) {
                String split = partition.get(key(row.game, row.name));
                if ("train".equals(split)) {
                    train.add(row);
                } else if ("test".equals(split)) {
                    test.add(row);
                } else {
                    throw new IllegalArgumentException("Falta la partición de " + row.name);
                }
            }
            if (train.isEmpty() || test.isEmpty()) {
                throw new IllegalArgumentException("Se requieren filas de entrenamiento y prueba para " + game);
            }

            Node tree = new Trainer(maxDepth, minLeaf).grow(train, 0);
            models.put(game, export(game, rows, train, test, tree, maxDepth, minLeaf, seed));
        }
        Files.createDirectories(output.toAbsolutePath().getParent());
        String json = models.entrySet().stream()
            .map(entry -> "  \"" + entry.getKey() + "\": " + entry.getValue())
            .collect(Collectors.joining(",\n", "{\n", "\n}\n"));
        Files.writeString(output, json);
        System.out.println("Árboles exportados a " + output);
    }

    private static String export(String game, List<Hero> rows, List<Hero> train, List<Hero> test,
                                 Node tree, int maxDepth, int minLeaf, int seed) {
        int[][] matrix = new int[CLASSES.size()][CLASSES.size()];
        int correct = 0;
        int baselineCorrect = 0;
        int baselineClass = majority(tree.counts);
        for (Hero hero : test) {
            int predicted = tree.predict(hero.values);
            matrix[hero.label][predicted]++;
            if (predicted == hero.label) {
                correct++;
            }
            if (baselineClass == hero.label) {
                baselineCorrect++;
            }
        }
        double accuracy = (double) correct / test.size();
        double baseline = (double) baselineCorrect / test.size();
        double macroF1 = macroF1(matrix);
        String display = game.equals("dota2") ? "Dota 2" : "Mobile Legends: Bang Bang";
        System.out.printf(Locale.ROOT, "%n%s | entrenamiento: %d | prueba: %d%n", display, train.size(), test.size());
        System.out.printf(Locale.ROOT, "Aciertos: %d/%d (%.2f%%) | base mayoritaria: %.2f%% | F1 macro: %.3f%n",
            correct, test.size(), 100 * accuracy, 100 * baseline, macroF1);
        System.out.println("Confusión (real × predicho): " + Arrays.deepToString(matrix));
        printTree(tree, "  ");

        List<String> features = new ArrayList<>();
        for (int i = 0; i < FEATURES.size(); i++) {
            Feature feature = FEATURES.get(i);
            int index = i;
            double min = rows.stream().mapToDouble(hero -> hero.values[index]).min().orElseThrow();
            double max = rows.stream().mapToDouble(hero -> hero.values[index]).max().orElseThrow();
            features.add("{\"key\":\"" + feature.key + "\",\"label\":\"" + feature.label
                + "\",\"min\":" + min + ",\"max\":" + max + ",\"step\":" + feature.step + "}");
        }
        return "{\"features\":[" + String.join(",", features) + "],\"classes\":[\""
            + String.join("\",\"", CLASSES) + "\"],\"algorithm\":\"CART (Gini) · Java\","
            + "\"metrics\":{\"train\":" + train.size() + ",\"test\":" + test.size()
            + ",\"accuracy\":" + accuracy + ",\"baseline\":" + baseline + ",\"macroF1\":" + macroF1
            + ",\"seed\":" + seed + ",\"maxDepth\":" + maxDepth + ",\"minLeaf\":" + minLeaf
            + ",\"confusion\":" + Arrays.deepToString(matrix) + "},\"tree\":" + tree.toJson() + "}";
    }

    private static double macroF1(int[][] matrix) {
        double sum = 0;
        for (int label = 0; label < matrix.length; label++) {
            int actual = Arrays.stream(matrix[label]).sum();
            int predicted = 0;
            for (int[] row : matrix) {
                predicted += row[label];
            }
            if (actual + predicted > 0) {
                sum += 2.0 * matrix[label][label] / (actual + predicted);
            }
        }
        return sum / matrix.length;
    }

    private static void printTree(Node node, String indent) {
        if (node.split == null) {
            System.out.printf(Locale.ROOT, "%s→ %s (%d)%n", indent, CLASSES.get(node.label), node.size());
            return;
        }
        System.out.printf(Locale.ROOT, "%s%s ≤ %.3f (%d)%n", indent,
            FEATURES.get(node.split.feature).label, node.split.threshold, node.size());
        printTree(node.left, indent + "  Sí ");
        printTree(node.right, indent + "  No ");
    }

    private static List<Hero> loadHeroes(Path path) throws IOException {
        List<Hero> heroes = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (Map<String, String> row : readCsv(path)) {
            String game = row.get("game");
            String name = row.get("name");
            int label = CLASSES.indexOf(row.get("target"));
            if (!Arrays.asList(GAMES).contains(game) || name == null || name.isBlank() || label < 0
                || !seen.add(key(game, name))) {
                throw new IllegalArgumentException("Héroe, juego o etiqueta inválidos: " + row);
            }
            double[] values = FEATURES.stream().mapToDouble(feature -> measure(row, feature.key)).toArray();
            heroes.add(new Hero(name, game, label, values));
        }
        return heroes;
    }

    private static double measure(Map<String, String> row, String field) {
        double value = Double.parseDouble(row.get(field));
        if (!Double.isFinite(value) || value < 0) {
            throw new IllegalArgumentException("Medida inválida para " + field + ": " + row.get("name"));
        }
        return value;
    }

    private static Map<String, String> loadPartition(Path path) throws IOException {
        Map<String, String> partition = new HashMap<>();
        for (Map<String, String> row : readCsv(path)) {
            String id = key(row.get("game"), row.get("name"));
            if (partition.putIfAbsent(id, row.get("split")) != null) {
                throw new IllegalArgumentException("Partición duplicada: " + id);
            }
        }
        return partition;
    }

    private static String key(String game, String name) {
        return game + "/" + name;
    }

    private static List<Map<String, String>> readCsv(Path path) throws IOException {
        List<String> lines = Files.readAllLines(path);
        if (lines.isEmpty()) {
            throw new IllegalArgumentException("CSV vacío: " + path);
        }
        List<String> columns = csvLine(lines.getFirst().replace("\uFEFF", ""));
        List<Map<String, String>> rows = new ArrayList<>();
        for (int i = 1; i < lines.size(); i++) {
            if (lines.get(i).isBlank()) {
                continue;
            }
            List<String> cells = csvLine(lines.get(i));
            if (cells.size() != columns.size()) {
                throw new IllegalArgumentException("Fila CSV inválida: " + path + ":" + (i + 1));
            }
            Map<String, String> row = new HashMap<>();
            for (int j = 0; j < columns.size(); j++) {
                row.put(columns.get(j), cells.get(j));
            }
            rows.add(row);
        }
        return rows;
    }

    private static List<String> csvLine(String line) {
        List<String> cells = new ArrayList<>();
        StringBuilder part = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char character = line.charAt(i);
            if (character == '"' && quoted && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                part.append('"');
                i++;
            } else if (character == '"') {
                quoted = !quoted;
            } else if (character == ',' && !quoted) {
                cells.add(part.toString());
                part.setLength(0);
            } else {
                part.append(character);
            }
        }
        if (quoted) {
            throw new IllegalArgumentException("Comillas CSV sin cerrar.");
        }
        cells.add(part.toString());
        return cells;
    }
}
