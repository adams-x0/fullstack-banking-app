pipeline {
    agent any

    environment {
        // AWS setup
        AWS_DEFAULT_REGION = 'us-east-1'
        S3_BUCKET = 'alex-jenkins'

        // App Server setup
        APP_SERVER_IP = '3.133.117.41' // e.g. 3.91.10.20 (just the IP, no port)
        APP_SERVER_USER = 'ec2-user'
        SSH_CREDENTIAL_ID = 'app-server-ssh-key' // ID of the credential in Jenkins

        // Frontend -> backend URL, baked into the React build by Vite
        VITE_API_URL = "http://${APP_SERVER_IP}:8080/api/v1/students"
    }

    tools {
        // defined in Jenkins global tool configuration
        maven 'Maven 3.9.12'
        nodejs 'NodeJS 24'
    }

    stages {
        stage('Build Backend') {
            steps {
                dir('backend') {
                    // Tests skipped so the build does not need database access
                    sh 'mvn clean package -DskipTests'
                }
            }
        }

        stage('Build Frontend') {
            steps {
                dir('frontend') {
                    sh 'npm install'
                    // VITE_API_URL is already set in the environment block above,
                    // so Vite picks it up and bakes it into dist/
                    sh 'npm run build'
                }
            }
        }

        stage('Deploy Backend (EC2)') {
            steps {
                withCredentials([
                    string(credentialsId: 'db-url', variable: 'DB_URL'),
                    string(credentialsId: 'db-username', variable: 'DB_USER'),
                    string(credentialsId: 'db-password', variable: 'DB_PASS')
                ]) {
                    sshagent([SSH_CREDENTIAL_ID]) {
                        // Prepare directory
                        sh "ssh -o StrictHostKeyChecking=no ${APP_SERVER_USER}@${APP_SERVER_IP} 'mkdir -p target'"

                        // Copy jar and Dockerfile
                        sh "scp -o StrictHostKeyChecking=no backend/target/*.jar ${APP_SERVER_USER}@${APP_SERVER_IP}:/home/${APP_SERVER_USER}/target/app.jar"
                        sh "scp -o StrictHostKeyChecking=no backend/Dockerfile ${APP_SERVER_USER}@${APP_SERVER_IP}:/home/${APP_SERVER_USER}/Dockerfile"

                        // Write the RDS settings to an env file on the app server.
                        // Single-quoted so Groovy never interpolates the secrets;
                        // the local shell expands them and pipes them over SSH.
                        sh '''
                            {
                                echo "DB_URL=$DB_URL"
                                echo "DB_USER=$DB_USER"
                                echo "DB_PASSWORD=$DB_PASS"
                            } | ssh -o StrictHostKeyChecking=no $APP_SERVER_USER@$APP_SERVER_IP \
                                'cat > backend.env && chmod 600 backend.env'
                        '''

                        // Build and run the backend container
                        sh """
                            ssh -o StrictHostKeyChecking=no ${APP_SERVER_USER}@${APP_SERVER_IP} '
                                docker build -t spring-backend .
                                docker stop spring-backend || true
                                docker rm spring-backend || true
                                docker run -d --name spring-backend \\
                                    --restart unless-stopped \\
                                    -p 8080:8080 \\
                                    --env-file backend.env \\
                                    spring-backend
                                docker image prune -f || true
                            '
                        """
                    }
                }
            }
        }

        stage('Deploy Frontend (S3)') {
            steps {
                dir('frontend') {
                    withAWS(credentials: 'aws-credentials', region: AWS_DEFAULT_REGION) {
                        sh "aws s3 sync dist/ s3://${S3_BUCKET} --delete"
                    }
                }
            }
        }
    }
}