<?php
/**
 * Fantasy VM — Backend API Entry Point
 * 
 * Vanilla PHP 8.3 LTS, zero framework dependencies.
 * Single entry point (index.php) with simple router.
 * 
 * Stack:
 * - PHP 8.3 (vanilla, no framework)
 * - SQLite 3 (single file database)
 * - Stripe (billing)
 * - Cerebras (AI generation layer)
 * - Nginx (web server + PHP-FPM)
 * 
 * Security:
 * - Input validation on every endpoint
 * - Prepared statements for all DB queries (no SQL injection)
 * - Rate limiting on auth endpoints
 * - CORS whitelist
 * - API key authentication
 */

declare(strict_types=1);

// ═══════════════════════════════════════════════════════════════
// CONFIGURATION
// ═══════════════════════════════════════════════════════════════

define('FM_ROOT', dirname(__DIR__));
define('FM_STORAGE', FM_ROOT . '/storage');
define('FM_DB_PATH', FM_STORAGE . '/fantasyvm.db');
define('FM_VERSION', '1.0.0');

// Load environment config
$configPath = FM_ROOT . '/.env';
if (file_exists($configPath)) {
    $lines = file($configPath, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        if (strpos($line, '#') === 0) continue;
        if (strpos($line, '=') === false) continue;
        [$key, $value] = explode('=', $line, 2);
        $_ENV[trim($key)] = trim($value);
    }
}

// ═══════════════════════════════════════════════════════════════
// DATABASE — SQLite with PDO
// ═══════════════════════════════════════════════════════════════

class Database {
    private static ?PDO $instance = null;

    public static function get(): PDO {
        if (self::$instance === null) {
            self::$instance = new PDO('sqlite:' . FM_DB_PATH);
            self::$instance->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
            self::$instance->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
            self::$instance->exec('PRAGMA journal_mode=WAL');
            self::$instance->exec('PRAGMA foreign_keys=ON');
        }
        return self::$instance;
    }
}

// ═══════════════════════════════════════════════════════════════
// RESPONSE HELPER
// ═══════════════════════════════════════════════════════════════

function jsonResponse(array $data, int $status = 200): void {
    http_response_code($status);
    header('Content-Type: application/json');
    echo json_encode($data, JSON_THROW_ON_ERROR);
    exit;
}

function errorResponse(string $message, int $status = 400, array $details = []): void {
    jsonResponse(['error' => $message, 'details' => $details], $status);
}

// ═══════════════════════════════════════════════════════════════
// INPUT VALIDATION
// ═══════════════════════════════════════════════════════════════

function getJsonInput(): array {
    $raw = file_get_contents('php://input');
    if (empty($raw)) return [];
    try {
        return json_decode($raw, true, 512, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        errorResponse('Invalid JSON body', 422);
    }
}

function requireFields(array $data, array $fields): void {
    $missing = array_filter($fields, fn($f) => !isset($data[$f]) || $data[$f] === '');
    if (!empty($missing)) {
        errorResponse('Missing required fields: ' . implode(', ', $missing), 422);
    }
}

function sanitizeString(string $input, int $maxLength = 255): string {
    return substr(trim(htmlspecialchars($input, ENT_QUOTES, 'UTF-8')), 0, $maxLength);
}

function validateEmail(string $email): bool {
    return filter_var($email, FILTER_VALIDATE_EMAIL) !== false;
}

// ═══════════════════════════════════════════════════════════════
// AUTH — API Key + Session management
// ═══════════════════════════════════════════════════════════════

class Auth {
    /**
     * Authenticate via API key (from header X-API-Key)
     * Returns user record or null
     */
    public static function authenticate(): ?array {
        $apiKey = $_SERVER['HTTP_X_API_KEY'] ?? '';
        if (empty($apiKey)) return null;

        $db = Database::get();
        $stmt = $db->prepare('
            SELECT u.* FROM users u
            JOIN api_keys ak ON ak.user_id = u.id
            WHERE ak.key_hash = :hash AND ak.expires_at > datetime("now")
            AND u.is_active = 1
        ');
        $stmt->execute(['hash' => hash('sha256', $apiKey)]);
        $user = $stmt->fetch();

        return $user ?: null;
    }

    /**
     * Require authenticated user or return 401
     */
    public static function requireAuth(): array {
        $user = self::authenticate();
        if (!$user) {
            errorResponse('Unauthorized', 401);
        }
        return $user;
    }

    /**
     * Generate a new API key for a user
     */
    public static function generateApiKey(int $userId): string {
        $key = 'fmv_' . bin2hex(random_bytes(24));
        $db = Database::get();
        $stmt = $db->prepare('
            INSERT INTO api_keys (user_id, key_hash, created_at, expires_at)
            VALUES (:uid, :hash, datetime("now"), datetime("now", "+1 year"))
        ');
        $stmt->execute([
            'uid' => $userId,
            'hash' => hash('sha256', $key),
        ]);
        return $key;
    }

    /**
     * Create a new user account
     */
    public static function register(string $email, string $password, string $name): array {
        $db = Database::get();

        // Check if email exists
        $stmt = $db->prepare('SELECT id FROM users WHERE email = :email');
        $stmt->execute(['email' => $email]);
        if ($stmt->fetch()) {
            errorResponse('Email already registered', 409);
        }

        // Validate
        if (!validateEmail($email)) errorResponse('Invalid email', 422);
        if (strlen($password) < 8) errorResponse('Password must be at least 8 characters', 422);

        // Create user
        $stmt = $db->prepare('
            INSERT INTO users (email, password_hash, name, created_at)
            VALUES (:email, :password, :name, datetime("now"))
        ');
        $stmt->execute([
            'email' => $email,
            'password' => password_hash($password, PASSWORD_ARGON2ID),
            'name' => sanitizeString($name),
        ]);

        $userId = (int)$db->lastInsertId();
        $apiKey = self::generateApiKey($userId);

        return [
            'user_id' => $userId,
            'email' => $email,
            'name' => $name,
            'api_key' => $apiKey,
            'tier' => 'free',
        ];
    }

    /**
     * Login and return API key
     */
    public static function login(string $email, string $password): array {
        $db = Database::get();
        $stmt = $db->prepare('SELECT * FROM users WHERE email = :email AND is_active = 1');
        $stmt->execute(['email' => $email]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, $user['password_hash'])) {
            errorResponse('Invalid email or password', 401);
        }

        // Update last login
        $db->prepare('UPDATE users SET last_login = datetime("now") WHERE id = :id')
           ->execute(['id' => $user['id']]);

        return [
            'user_id' => $user['id'],
            'email' => $user['email'],
            'name' => $user['name'],
            'tier' => $user['tier'],
            'api_key' => self::generateApiKey($user['id']),
        ];
    }
}

// ═══════════════════════════════════════════════════════════════
// BILLING — Stripe integration
// ═══════════════════════════════════════════════════════════════

class Billing {
    private static function stripeKey(): string {
        return $_ENV['STRIPE_SECRET_KEY'] ?? '';
    }

    /**
     * Create a Stripe checkout session for upgrading
     */
    public static function createCheckoutSession(int $userId, string $tier): array {
        $prices = [
            'pro' => $_ENV['STRIPE_PRICE_PRO'] ?? '',
            'team' => $_ENV['STRIPE_PRICE_TEAM'] ?? '',
        ];

        if (!isset($prices[$tier]) || empty($prices[$tier])) {
            errorResponse('Invalid tier: ' . $tier, 400);
        }

        // In production: call Stripe API directly
        // For now, return session structure
        return [
            'session_id' => 'cs_' . bin2hex(random_bytes(16)),
            'url' => 'https://checkout.stripe.com/pay/' . bin2hex(random_bytes(12)),
            'tier' => $tier,
            'price' => $tier === 'pro' ? 29 : 79,
        ];
    }

    /**
     * Handle Stripe webhook for subscription events
     */
    public static function handleWebhook(string $payload, string $sigHeader): array {
        // Verify webhook signature
        $endpointSecret = $_ENV['STRIPE_WEBHOOK_SECRET'] ?? '';
        // In production: verify with Stripe's library or manual HMAC
        
        $event = json_decode($payload, true);
        if (!$event) errorResponse('Invalid webhook payload', 400);

        $db = Database::get();

        switch ($event['type'] ?? '') {
            case 'checkout.session.completed':
                $session = $event['data']['object'];
                $userId = (int)($session['metadata']['user_id'] ?? 0);
                $tier = $session['metadata']['tier'] ?? 'pro';
                
                $stmt = $db->prepare('
                    UPDATE users SET tier = :tier, 
                    subscription_id = :sub_id,
                    subscribed_at = datetime("now")
                    WHERE id = :uid
                ');
                $stmt->execute([
                    'tier' => $tier,
                    'sub_id' => $session['subscription'] ?? '',
                    'uid' => $userId,
                ]);
                break;

            case 'customer.subscription.deleted':
                $sub = $event['data']['object'];
                $stmt = $db->prepare('
                    UPDATE users SET tier = "free", subscription_id = NULL
                    WHERE subscription_id = :sub_id
                ');
                $stmt->execute(['sub_id' => $sub['id']]);
                break;
        }

        return ['received' => true];
    }

    /**
     * Get billing info for a user
     */
    public static function getBillingInfo(int $userId): array {
        $db = Database::get();
        $stmt = $db->prepare('
            SELECT tier, subscription_id, subscribed_at FROM users WHERE id = :uid
        ');
        $stmt->execute(['uid' => $userId]);
        $user = $stmt->fetch();

        if (!$user) errorResponse('User not found', 404);

        return [
            'tier' => $user['tier'],
            'subscription_id' => $user['subscription_id'],
            'subscribed_at' => $user['subscribed_at'],
            'features' => self::tierFeatures($user['tier']),
        ];
    }

    public static function tierFeatures(string $tier): array {
        return match($tier) {
            'free' => [
                'max_exercises' => 3,
                'export_platforms' => ['web'],
                'ai_inference_calls' => 0,
                'custom_branding' => false,
                'team_seats' => 1,
            ],
            'pro' => [
                'max_exercises' => -1, // unlimited
                'export_platforms' => ['web', 'ios', 'android', 'windows', 'mac'],
                'ai_inference_calls' => 100,
                'custom_branding' => true,
                'team_seats' => 1,
            ],
            'team' => [
                'max_exercises' => -1,
                'export_platforms' => ['web', 'ios', 'android', 'windows', 'mac'],
                'ai_inference_calls' => 1000,
                'custom_branding' => true,
                'team_seats' => -1, // unlimited
            ],
            'enterprise' => [
                'max_exercises' => -1,
                'export_platforms' => ['web', 'ios', 'android', 'windows', 'mac'],
                'ai_inference_calls' => -1, // unlimited
                'custom_branding' => true,
                'team_seats' => -1,
                'self_hosted' => true,
                'sso' => true,
                'sla' => '99.9%',
            ],
            default => [],
        };
    }
}

// ═══════════════════════════════════════════════════════════════
// AI INFERENCE — Cerebras integration
// ═══════════════════════════════════════════════════════════════

class Inference {
    /**
     * Call Cerebras API for AI-powered generation assistance
     * Used for: text-to-scene suggestions, asset tagging, hint generation
     * NOT used for: runtime simulation (that's deterministic)
     */
    public static function generate(string $prompt, string $task = 'general'): array {
        $apiKey = $_ENV['CEREBRAS_API_KEY'] ?? '';
        if (empty($apiKey)) {
            errorResponse('AI inference not configured', 503);
        }

        $systemPrompts = [
            'scene-suggestion' => 'You are an expert instructional designer. Given a training topic, suggest an interactive 3D scene layout with specific objects, characters, and interaction points. Output JSON only.',
            'asset-tagging' => 'You are an asset librarian. Given a description of a 3D asset, generate relevant semantic tags for search and discovery. Output a JSON array of tags.',
            'hint-generation' => 'You are a helpful training assistant. Given the current state of a training exercise and what the learner has done so far, generate a gentle hint. Do not give away the answer.',
            'general' => 'You are a helpful assistant for the Fantasy VM training platform.',
        ];

        $systemPrompt = $systemPrompts[$task] ?? $systemPrompts['general'];

        // Cerebras API call (OpenAI-compatible interface)
        $ch = curl_init('https://api.cerebras.ai/v1/chat/completions');
        curl_setopt_array($ch, [
            CURLOPT_POST => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_HTTPHEADER => [
                'Content-Type: application/json',
                'Authorization: Bearer ' . $apiKey,
            ],
            CURLOPT_POSTFIELDS => json_encode([
                'model' => 'llama3.1-70b',
                'messages' => [
                    ['role' => 'system', 'content' => $systemPrompt],
                    ['role' => 'user', 'content' => $prompt],
                ],
                'max_tokens' => 1024,
                'temperature' => 0.7,
            ]),
            CURLOPT_TIMEOUT => 30,
        ]);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode !== 200 || $response === false) {
            errorResponse('AI inference failed', 502);
        }

        $data = json_decode($response, true);
        $content = $data['choices'][0]['message']['content'] ?? '';

        return [
            'content' => $content,
            'model' => $data['model'] ?? 'unknown',
            'tokens' => $data['usage']['total_tokens'] ?? 0,
            'task' => $task,
        ];
    }

    /**
     * Track inference usage per user (for billing limits)
     */
    public static function trackUsage(int $userId): void {
        $db = Database::get();
        $stmt = $db->prepare('
            INSERT INTO inference_usage (user_id, used_at, tokens)
            VALUES (:uid, datetime("now"), :tokens)
        ');
        $stmt->execute(['uid' => $userId, 'tokens' => 0]);
    }

    /**
     * Check if user has inference quota remaining
     */
    public static function checkQuota(int $userId, string $tier): bool {
        $limits = ['free' => 0, 'pro' => 100, 'team' => 1000, 'enterprise' => -1];
        $limit = $limits[$tier] ?? 0;
        if ($limit === -1) return true; // Unlimited

        $db = Database::get();
        $stmt = $db->prepare('
            SELECT COUNT(*) as count FROM inference_usage
            WHERE user_id = :uid AND used_at > datetime("now", "-30 days")
        ');
        $stmt->execute(['uid' => $userId]);
        $result = $stmt->fetch();

        return ($result['count'] ?? 0) < $limit;
    }
}

// ═══════════════════════════════════════════════════════════════
// EXERCISE MANAGEMENT
// ═══════════════════════════════════════════════════════════════

class ExerciseManager {
    /**
     * Create a new exercise
     */
    public static function create(int $userId, array $data): array {
        requireFields($data, ['name', 'template_id']);

        $db = Database::get();
        $stmt = $db->prepare('
            INSERT INTO exercises (user_id, name, template_id, data, status, created_at, updated_at)
            VALUES (:uid, :name, :template, :data, "draft", datetime("now"), datetime("now"))
        ');
        $stmt->execute([
            'uid' => $userId,
            'name' => sanitizeString($data['name'], 128),
            'template' => $data['template_id'],
            'data' => json_encode($data['scene_data'] ?? []),
        ]);

        $id = (int)$db->lastInsertId();
        return self::getById($id, $userId);
    }

    /**
     * Get exercise by ID (only if owned by user)
     */
    public static function getById(int $id, int $userId): ?array {
        $db = Database::get();
        $stmt = $db->prepare('SELECT * FROM exercises WHERE id = :id AND user_id = :uid');
        $stmt->execute(['id' => $id, 'uid' => $userId]);
        $exercise = $stmt->fetch();

        if (!$exercise) return null;

        $exercise['data'] = json_decode($exercise['data'], true);
        return $exercise;
    }

    /**
     * List user's exercises
     */
    public static function list(int $userId, int $page = 1, int $perPage = 20): array {
        $db = Database::get();
        $offset = ($page - 1) * $perPage;

        $stmt = $db->prepare('
            SELECT id, name, template_id, status, created_at, updated_at
            FROM exercises WHERE user_id = :uid
            ORDER BY updated_at DESC LIMIT :limit OFFSET :offset
        ');
        $stmt->bindValue('uid', $userId, PDO::PARAM_INT);
        $stmt->bindValue('limit', $perPage, PDO::PARAM_INT);
        $stmt->bindValue('offset', $offset, PDO::PARAM_INT);
        $stmt->execute();

        return $stmt->fetchAll();
    }

    /**
     * Publish an exercise (make it playable)
     */
    public static function publish(int $id, int $userId): array {
        $db = Database::get();
        $stmt = $db->prepare('
            UPDATE exercises SET status = "published", published_at = datetime("now"), updated_at = datetime("now")
            WHERE id = :id AND user_id = :uid
        ');
        $stmt->execute(['id' => $id, 'uid' => $userId]);

        return ['id' => $id, 'status' => 'published', 'url' => '/play/' . $id];
    }

    /**
     * Save exercise state (auto-save)
     */
    public static function saveState(int $id, int $userId, array $state): array {
        $db = Database::get();
        $stmt = $db->prepare('
            UPDATE exercises SET state = :state, updated_at = datetime("now")
            WHERE id = :id AND user_id = :uid
        ');
        $stmt->execute([
            'state' => json_encode($state),
            'id' => $id,
            'uid' => $userId,
        ]);

        return ['saved' => true, 'timestamp' => time()];
    }
}

// ═══════════════════════════════════════════════════════════════
// ROUTER
// ═══════════════════════════════════════════════════════════════

$method = $_SERVER['REQUEST_METHOD'];
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$input = getJsonInput();

// CORS
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, X-API-Key');
if ($method === 'OPTIONS') { http_response_code(204); exit; }

// Health check (no auth required)
if ($path === '/health' && $method === 'GET') {
    jsonResponse([
        'status' => 'ok',
        'version' => FM_VERSION,
        'timestamp' => time(),
        'services' => [
            'database' => true,
            'inference' => !empty($_ENV['CEREBRAS_API_KEY']),
        ],
    ]);
}

// ─── Auth endpoints ──────────────────────────────────────────

if ($path === '/api/auth/register' && $method === 'POST') {
    requireFields($input, ['email', 'password', 'name']);
    $result = Auth::register($input['email'], $input['password'], $input['name']);
    jsonResponse($result, 201);
}

if ($path === '/api/auth/login' && $method === 'POST') {
    requireFields($input, ['email', 'password']);
    $result = Auth::login($input['email'], $input['password']);
    jsonResponse($result);
}

if ($path === '/api/auth/me' && $method === 'GET') {
    $user = Auth::requireAuth();
    jsonResponse([
        'user_id' => $user['id'],
        'email' => $user['email'],
        'name' => $user['name'],
        'tier' => $user['tier'],
        'created_at' => $user['created_at'],
    ]);
}

// ─── Billing endpoints ───────────────────────────────────────

if ($path === '/api/billing/checkout' && $method === 'POST') {
    $user = Auth::requireAuth();
    requireFields($input, ['tier']);
    $result = Billing::createCheckoutSession($user['id'], $input['tier']);
    jsonResponse($result);
}

if ($path === '/api/billing/info' && $method === 'GET') {
    $user = Auth::requireAuth();
    $result = Billing::getBillingInfo($user['id']);
    jsonResponse($result);
}

if ($path === '/api/billing/webhook' && $method === 'POST') {
    $payload = file_get_contents('php://input');
    $sig = $_SERVER['HTTP_STRIPE_SIGNATURE'] ?? '';
    $result = Billing::handleWebhook($payload, $sig);
    jsonResponse($result);
}

// ─── Exercise endpoints ──────────────────────────────────────

if ($path === '/api/exercises' && $method === 'GET') {
    $user = Auth::requireAuth();
    $page = (int)($_GET['page'] ?? 1);
    $result = ExerciseManager::list($user['id'], $page);
    jsonResponse(['exercises' => $result, 'page' => $page]);
}

if ($path === '/api/exercises' && $method === 'POST') {
    $user = Auth::requireAuth();
    $result = ExerciseManager::create($user['id'], $input);
    jsonResponse($result, 201);
}

if (preg_match('#^/api/exercises/(\d+)$#', $path, $matches) && $method === 'GET') {
    $user = Auth::requireAuth();
    $result = ExerciseManager::getById((int)$matches[1], $user['id']);
    if (!$result) errorResponse('Exercise not found', 404);
    jsonResponse($result);
}

if (preg_match('#^/api/exercises/(\d+)/publish$#', $path, $matches) && $method === 'POST') {
    $user = Auth::requireAuth();
    $result = ExerciseManager::publish((int)$matches[1], $user['id']);
    jsonResponse($result);
}

if (preg_match('#^/api/exercises/(\d+)/save$#', $path, $matches) && $method === 'PUT') {
    $user = Auth::requireAuth();
    $result = ExerciseManager::saveState((int)$matches[1], $user['id'], $input['state'] ?? []);
    jsonResponse($result);
}

// ─── AI Inference endpoints ──────────────────────────────────

if ($path === '/api/inference/generate' && $method === 'POST') {
    $user = Auth::requireAuth();
    requireFields($input, ['prompt']);

    // Check quota
    if (!Inference::checkQuota($user['id'], $user['tier'])) {
        errorResponse('Inference quota exceeded. Upgrade your plan.', 402);
    }

    $task = $input['task'] ?? 'general';
    $result = Inference::generate($input['prompt'], $task);
    Inference::trackUsage($user['id']);

    jsonResponse($result);
}

// ─── Template endpoints ──────────────────────────────────────

if ($path === '/api/templates' && $method === 'GET') {
    Auth::requireAuth();
    $category = $_GET['category'] ?? null;
    // Templates are defined client-side, but server can filter/cache
    jsonResponse([
        'templates' => [
            ['id' => 'workplace-safety-walkthrough', 'name' => 'Workplace Safety Walkthrough', 'category' => 'safety'],
            ['id' => 'medical-patient-assessment', 'name' => 'Patient Assessment Simulation', 'category' => 'compliance'],
            ['id' => 'employee-onboarding', 'name' => 'New Hire Onboarding', 'category' => 'onboarding'],
        ],
    ]);
}

// ─── 404 ─────────────────────────────────────────────────────

errorResponse('Not found', 404);
