pipeline {
    agent any

    triggers {
        // Automatically polls GitHub main every minute and triggers CI/CD on new pushes
        pollSCM('* * * * *')
    }

    tools {
        maven 'maven3'
    }

    environment {
        PROJECT_NAME        = 'ServerPulse'
        SONAR_PROJECT_KEY   = 'serverpulse'
        SONAR_PROJECT_NAME  = 'ServerPulse'
        NEXUS_URL           = 'http://127.0.0.1:8081'
        NEXUS_REPO          = 'serverpulse-maven'
        NEXUS_CRED_ID       = 'nexus-credentials'
        IMAGE_VERSION       = "1.0.${env.BUILD_NUMBER}"
        BACKEND_IMAGE       = "serverpulse-backend:${IMAGE_VERSION}"
        FRONTEND_IMAGE      = "serverpulse-frontend:${IMAGE_VERSION}"
        K8S_NAMESPACE       = 'serverpulse'
        K8S_BACKEND_URL     = 'http://127.0.0.1:30800'
        PROMETHEUS_URL      = 'http://127.0.0.1:9090'
    }

    stages {
        stage('1. Checkout') {
            steps {
                checkout scm
                sh '''
                    echo "=== ServerPulse Git Revision ==="
                    git rev-parse --short HEAD
                    git log -1 --oneline
                '''
            }
        }

        stage('2. Environment Validation') {
            steps {
                sh '''
                    mkdir -p reports
                    echo "=== Validating CI/CD Toolchain & Secret Hygiene ==="
                    python3 --version
                    node --version
                    npm --version
                    java -version
                    mvn --version
                    docker --version
                    kubectl version --client
                    if command -v gitleaks >/dev/null 2>&1; then
                        gitleaks detect --source . --report-format json --report-path reports/gitleaks-report.json --no-banner
                        echo "[PASS] Gitleaks secret scan passed with zero leaked credentials."
                    else
                        echo "[ERROR] gitleaks binary missing on build agent" >&2
                        exit 1
                    fi
                '''
            }
        }

        stage('3. Dependency Installation') {
            steps {
                sh '''
                    python3 -m venv .ci-venv
                    .ci-venv/bin/pip install --upgrade pip -q
                    .ci-venv/bin/pip install -r backend/requirements.txt -q
                    cd frontend
                    npm ci --no-audit --no-fund
                '''
            }
        }

        stage('4. Maven Build') {
            steps {
                dir('java-component') {
                    sh '''
                        mvn clean test package
                        ls -lh target/serverpulse-deployment-verifier-1.0.0.jar
                    '''
                }
            }
            post {
                always {
                    junit allowEmptyResults: false, testResults: 'java-component/target/surefire-reports/*.xml'
                }
            }
        }

        stage('5. Backend Tests') {
            steps {
                sh '''
                    PYTHONPATH=. .ci-venv/bin/pytest tests/backend \
                        -k "not test_real_clamav_engine_scan_execution" \
                        --junitxml=reports/pytest-backend.xml \
                        --cov=backend/app \
                        --cov-report=xml:reports/backend-coverage.xml \
                        -v
                '''
            }
            post {
                always {
                    junit allowEmptyResults: false, testResults: 'reports/pytest-backend.xml'
                }
            }
        }

        stage('6. Frontend Tests') {
            steps {
                dir('frontend') {
                    sh 'npm test -- --coverage --coverageReporters=lcov'
                }
            }
        }

        stage('7. Integration Tests') {
            steps {
                sh '''
                    PYTHONPATH=. .ci-venv/bin/pytest tests/integration \
                        --junitxml=reports/pytest-integration.xml \
                        -v
                '''
            }
            post {
                always {
                    junit allowEmptyResults: false, testResults: 'reports/pytest-integration.xml'
                }
            }
        }

        stage('8. SonarQube Analysis') {
            environment {
                SCANNER_HOME = tool 'sonarscanner'
            }
            steps {
                withSonarQubeEnv('SonarQube') {
                    sh '''
                        ${SCANNER_HOME}/bin/sonar-scanner \
                            -Dsonar.host.url=${SONAR_HOST_URL} \
                            -Dsonar.login=${SONAR_AUTH_TOKEN} \
                            -Dsonar.projectVersion=${IMAGE_VERSION}
                    '''
                }
            }
        }

        stage('9. SonarQube Quality Gate') {
            steps {
                withSonarQubeEnv('SonarQube') {
                    sh '''
                        CE_TASK_ID=$(grep '^ceTaskId=' .scannerwork/report-task.txt | cut -d'=' -f2)
                        echo "Waiting for SonarQube Compute Engine task: ${CE_TASK_ID}"
                        ANALYSIS_ID=""
                        for i in $(seq 1 40); do
                            TASK_JSON=$(curl -fsS -u "${SONAR_AUTH_TOKEN}:" "${SONAR_HOST_URL}/api/ce/task?id=${CE_TASK_ID}")
                            TASK_STATUS=$(echo "${TASK_JSON}" | jq -r '.task.status')
                            echo "Attempt ${i}: SonarQube CE task status = ${TASK_STATUS}"
                            if [ "${TASK_STATUS}" = "SUCCESS" ]; then
                                ANALYSIS_ID=$(echo "${TASK_JSON}" | jq -r '.task.analysisId')
                                break
                            elif [ "${TASK_STATUS}" = "FAILED" ] || [ "${TASK_STATUS}" = "CANCELED" ]; then
                                echo "[FAIL] SonarQube analysis task ${TASK_STATUS}" >&2
                                exit 1
                            fi
                            sleep 3
                        done
                        test -n "${ANALYSIS_ID}"
                        QG_JSON=$(curl -fsS -u "${SONAR_AUTH_TOKEN}:" "${SONAR_HOST_URL}/api/qualitygates/project_status?analysisId=${ANALYSIS_ID}")
                        echo "${QG_JSON}" | tee reports/sonarqube-quality-gate.json
                        QG_STATUS=$(echo "${QG_JSON}" | jq -r '.projectStatus.status')
                        echo "=== SonarQube Quality Gate Status: ${QG_STATUS} ==="
                        if [ "${QG_STATUS}" != "OK" ]; then
                            echo "[FAIL] SonarQube Quality Gate did not pass (status=${QG_STATUS})" >&2
                            exit 1
                        fi
                    '''
                }
            }
        }

        stage('10. Nexus Artifact Publishing') {
            steps {
                withCredentials([usernamePassword(credentialsId: "${NEXUS_CRED_ID}", usernameVariable: 'NEXUS_USER', passwordVariable: 'NEXUS_PASS')]) {
                    sh '''
                        GROUP_PATH="com/wajahat/serverpulse/serverpulse-deployment-verifier/${IMAGE_VERSION}"
                        JAR_NAME="serverpulse-deployment-verifier-${IMAGE_VERSION}.jar"
                        POM_NAME="serverpulse-deployment-verifier-${IMAGE_VERSION}.pom"

                        curl -fsS -u "${NEXUS_USER}:${NEXUS_PASS}" \
                            --upload-file java-component/target/serverpulse-deployment-verifier-1.0.0.jar \
                            "${NEXUS_URL}/repository/${NEXUS_REPO}/${GROUP_PATH}/${JAR_NAME}"

                        curl -fsS -u "${NEXUS_USER}:${NEXUS_PASS}" \
                            --upload-file java-component/pom.xml \
                            "${NEXUS_URL}/repository/${NEXUS_REPO}/${GROUP_PATH}/${POM_NAME}"

                        echo "=== Verifying Published Artifact Retrieval from Nexus ==="
                        HTTP_CODE=$(curl -s -o /tmp/verified-verifier.jar -w "%{http_code}" -u "${NEXUS_USER}:${NEXUS_PASS}" \
                            "${NEXUS_URL}/repository/${NEXUS_REPO}/${GROUP_PATH}/${JAR_NAME}")
                        test "${HTTP_CODE}" = "200"
                        test -s /tmp/verified-verifier.jar
                        ls -lh /tmp/verified-verifier.jar
                    '''
                }
            }
        }

        stage('11. Docker Image Build') {
            steps {
                sh '''
                    docker build -f docker/Dockerfile.backend -t ${BACKEND_IMAGE} -t serverpulse-backend:latest .
                    docker build -f docker/Dockerfile.frontend -t ${FRONTEND_IMAGE} -t serverpulse-frontend:latest .
                    docker images | grep -E "serverpulse-(backend|frontend)"
                '''
            }
        }

        stage('12. Docker Image Validation') {
            steps {
                sh '''
                    echo "=== Trivy Filesystem & Container Image Vulnerability Scan ==="
                    trivy fs --scanners vuln,misconfig --format json --output reports/trivy-fs.json .
                    trivy image --format json --output reports/trivy-backend-image.json ${BACKEND_IMAGE}
                    trivy image --format table ${BACKEND_IMAGE} | head -n 45 > reports/trivy-summary.txt
                    cat reports/trivy-summary.txt

                    echo "=== Ephemeral Container Health Validation ==="
                    docker rm -f sp-ci-smoke >/dev/null 2>&1 || true
                    SMOKE_SECRET=$(python3 -c "import secrets; print(secrets.token_hex(24))")
                    docker run -d --name sp-ci-smoke -e SERVERPULSE_JWT_SECRET="${SMOKE_SECRET}" -p 18000:8000 ${BACKEND_IMAGE}
                    sleep 4
                    java -jar java-component/target/serverpulse-deployment-verifier-1.0.0.jar --base-url http://127.0.0.1:18000 --mode all
                    docker rm -f sp-ci-smoke
                '''
            }
        }

        stage('13. Kubernetes Deployment') {
            steps {
                sh '''
                    if command -v kind >/dev/null 2>&1 && kind get clusters 2>/dev/null | grep -qx "serverpulse"; then
                        kind load docker-image ${BACKEND_IMAGE} --name serverpulse
                        kind load docker-image ${FRONTEND_IMAGE} --name serverpulse
                    fi

                    kubectl apply -f kubernetes/00-namespace.yaml
                    kubectl apply -f kubernetes/01-configmap.yaml
                    if ! kubectl -n ${K8S_NAMESPACE} get secret serverpulse-secrets >/dev/null 2>&1; then
                        JWT_SEC=$(python3 -c "import secrets; print(secrets.token_hex(32))")
                        ENR_SEC=$(python3 -c "import secrets; print(secrets.token_hex(16))")
                        kubectl -n ${K8S_NAMESPACE} create secret generic serverpulse-secrets \
                            --from-literal=SERVERPULSE_JWT_SECRET="${JWT_SEC}" \
                            --from-literal=SERVERPULSE_ENROLLMENT_KEY="${ENR_SEC}"
                    fi
                    kubectl apply -f kubernetes/03-pvc.yaml
                    kubectl apply -f kubernetes/04-backend-deployment.yaml
                    kubectl apply -f kubernetes/05-frontend-deployment.yaml
                    kubectl apply -f kubernetes/06-services.yaml
                    kubectl apply -f kubernetes/07-hpa.yaml

                    kubectl -n ${K8S_NAMESPACE} set image deployment/serverpulse-backend backend=${BACKEND_IMAGE}
                    kubectl -n ${K8S_NAMESPACE} set image deployment/serverpulse-frontend frontend=${FRONTEND_IMAGE}
                '''
            }
        }

        stage('14. Deployment Verification') {
            steps {
                sh '''
                    kubectl -n ${K8S_NAMESPACE} rollout status deployment/serverpulse-backend --timeout=120s
                    kubectl -n ${K8S_NAMESPACE} rollout status deployment/serverpulse-frontend --timeout=120s
                    kubectl -n ${K8S_NAMESPACE} get pods -o wide
                    kubectl -n ${K8S_NAMESPACE} get svc
                    kubectl -n ${K8S_NAMESPACE} get hpa
                    java -jar java-component/target/serverpulse-deployment-verifier-1.0.0.jar --base-url ${K8S_BACKEND_URL} --mode health
                    curl -fsS http://127.0.0.1:30080/ | head -n 5
                '''
            }
        }

        stage('15. Prometheus Metrics Verification') {
            steps {
                sh '''
                    java -jar java-component/target/serverpulse-deployment-verifier-1.0.0.jar --base-url ${K8S_BACKEND_URL} --mode metrics
                    sleep 6
                    curl -fsS "${PROMETHEUS_URL}/-/healthy"
                    curl -fsS "${PROMETHEUS_URL}/api/v1/query?query=serverpulse_sqlite_schema_version" | tee reports/prometheus-query.json
                    grep -q '"status":"success"' reports/prometheus-query.json
                '''
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'reports/**, java-component/target/serverpulse-deployment-verifier-1.0.0.jar', allowEmptyArchive: true
            sh 'rm -rf .ci-venv /tmp/verified-verifier.jar || true'
        }
    }
}
